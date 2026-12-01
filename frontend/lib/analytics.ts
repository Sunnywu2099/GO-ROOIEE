/**
 * W6 埋点 SDK —— 纯 TS、零新增 npm 依赖、SSR 安全、Cookie 同意硬前置。
 *
 * - 未 setConsent(true) 之前，不发出任何 /tracking/utm 或 /events 请求（合规硬前置）。
 * - 上报失败静默 .catch(() => {})，绝不阻塞交互、不产生 unhandled rejection。
 * - 请求统一走 lib/api.ts 的 trackingApi（解包 / 幂等键 / 错误处理口径一致）。
 */

import { newIdempotencyKey, trackingApi } from './api';
import type { TrackedEventName } from './types';

const SID_KEY = 'rooiee_sid';
const CONSENT_KEY = 'rooiee_consent';

function storage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

function safeGet(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null; // SSR / 隐私模式下 localStorage 不可用
  }
}

function safeSet(key: string, value: string): void {
  try {
    storage()?.setItem(key, value);
  } catch {
    /* 忽略存储不可用 */
  }
}

function generateSid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // 与 api.ts 同源的 UUID v4 兜底，避免非安全上下文下 randomUUID 缺失
  return newIdempotencyKey();
}

/** 读/生成会话 id（crypto.randomUUID），存 localStorage["rooiee_sid"] */
export function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  const existing = safeGet(SID_KEY);
  if (existing) return existing;
  const sid = generateSid();
  safeSet(SID_KEY, sid);
  return sid;
}

/** 是否已同意（仅严格 true 算同意） */
export function hasConsent(): boolean {
  if (typeof window === 'undefined') return false;
  return safeGet(CONSENT_KEY) === 'true';
}

/** 是否已做出同意/拒绝选择：同意条据此显隐，做过选择就不再打扰 */
export function hasConsentDecision(): boolean {
  if (typeof window === 'undefined') return false;
  const value = safeGet(CONSENT_KEY);
  return value === 'true' || value === 'false';
}

export function setConsent(value: boolean): void {
  if (typeof window === 'undefined') return;
  safeSet(CONSENT_KEY, value ? 'true' : 'false');
}

/** 供注册回传的归因会话 id：未同意返回 undefined，不给未授权会话建立关联 */
export function getUtmSessionId(): string | undefined {
  if (typeof window === 'undefined' || !hasConsent()) return undefined;
  return getSessionId() || undefined;
}

/**
 * 从 window.location.search 解析 5 个 utm 参数 + landing_path，仅在已同意时
 * POST /tracking/utm。未同意不发任何请求；失败静默。
 */
export function reportUtm(): void {
  if (typeof window === 'undefined' || !hasConsent()) return;
  const params = new URLSearchParams(window.location.search);
  void trackingApi
    .reportUtm({
      session_id: getSessionId(),
      landing_path: window.location.pathname,
      consent_given: true,
      utm_source: params.get('utm_source') ?? undefined,
      utm_medium: params.get('utm_medium') ?? undefined,
      utm_campaign: params.get('utm_campaign') ?? undefined,
      utm_term: params.get('utm_term') ?? undefined,
      utm_content: params.get('utm_content') ?? undefined,
    })
    .catch(() => {});
}

/** 事件埋点：未同意直接 return；POST /events 失败静默 */
export function track(
  eventName: TrackedEventName,
  properties?: Record<string, unknown>,
): void {
  if (typeof window === 'undefined' || !hasConsent()) return;
  void trackingApi
    .track({
      event_name: eventName,
      session_id: getSessionId(),
      consent_given: true,
      ...(properties ? { properties } : {}),
    })
    .catch(() => {});
}
