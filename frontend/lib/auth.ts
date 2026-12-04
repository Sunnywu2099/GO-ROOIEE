/**
 * Token 与登录墙上下文存取（骨架级）。
 * 对齐 02 §5.3：游客触发参与动作时写 returnTo + intent，登录成功后读回续做。
 * 生产接入真实 JWT 时，把 access token 升级为 HttpOnly Cookie + 刷新流程即可。
 */

const TOKEN_KEY = 'questly.access_token';
const REFRESH_KEY = 'questly.refresh_token';
const RETURN_KEY = 'questly.returnTo';
const INTENT_KEY = 'questly.intent';

export interface LoginIntent {
  type: 'accept' | 'submit' | 'openbox' | 'post';
  taskId?: number;
}

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null; // SSR / 隐私模式下 localStorage 可能不可用
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    /* 忽略存储不可用的情况 */
  }
}

function safeRemove(storage: Storage | undefined, key: string): void {
  try {
    storage?.removeItem(key);
  } catch {
    /* 忽略 */
  }
}

function browserStorage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

function session(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.sessionStorage;
}

/* ------------------------------ Token ------------------------------ */
export function getAccessToken(): string | null {
  return safeGet(browserStorage(), TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return safeGet(browserStorage(), REFRESH_KEY);
}

export function setTokens(accessToken: string, refreshToken?: string): void {
  safeSet(browserStorage(), TOKEN_KEY, accessToken);
  if (refreshToken) safeSet(browserStorage(), REFRESH_KEY, refreshToken);
}

export function clearTokens(): void {
  safeRemove(browserStorage(), TOKEN_KEY);
  safeRemove(browserStorage(), REFRESH_KEY);
}

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken());
}

/* --------------------------- 登录墙 returnTo --------------------------- */
/** 保存断点续做目标；路径必须是站内相对路径（防开放重定向） */
export function saveReturnTo(path: string, intent?: LoginIntent): void {
  safeSet(session(), RETURN_KEY, sanitizeReturnTo(path));
  if (intent) safeSet(session(), INTENT_KEY, JSON.stringify(intent));
}

export function getReturnTo(): string | null {
  const raw = safeGet(session(), RETURN_KEY);
  return raw ? sanitizeReturnTo(raw) : null;
}

export function getIntent(): LoginIntent | null {
  const raw = safeGet(session(), INTENT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LoginIntent;
  } catch {
    return null;
  }
}

export function clearReturnTo(): void {
  safeRemove(session(), RETURN_KEY);
  safeRemove(session(), INTENT_KEY);
}

/**
 * 防开放重定向：仅允许以 / 开头且不以 // 开头的站内相对路径。
 * 同时拦截反斜杠变体（/\/evil.com）与协议相对 URL。
 */
export function sanitizeReturnTo(path: string | null | undefined): string {
  if (!path) return '/tasks';
  if (path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')) {
    return path;
  }
  return '/tasks';
}

/** 触发登录墙的统一入口：记录来源路径与意图，返回供登录页使用的跳转地址 */
export function triggerLoginWall(intent?: LoginIntent): string {
  const path =
    typeof window === 'undefined'
      ? '/tasks'
      : `${window.location.pathname}${window.location.search}`;
  saveReturnTo(path, intent);
  return `/login?next=${encodeURIComponent(path)}`;
}

/* --------------------------- Admin UX gate --------------------------- */
/**
 * Lightweight marker read by middleware to keep the admin shell hidden from
 * visitors who never signed in as an admin. NOT a security boundary: every
 * /api/v1/admin* endpoint re-checks the admin role server-side. This cookie is
 * intentionally JS-writable (login sets it), so it can be forged — never rely
 * on it for authorization.
 */
const CONSOLE_GATE_KEY = 'rooiee_console';

export function setConsoleGate(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${CONSOLE_GATE_KEY}=1; path=/; max-age=604800; SameSite=Lax`;
}

export function clearConsoleGate(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${CONSOLE_GATE_KEY}=; path=/; max-age=0; SameSite=Lax`;
}
