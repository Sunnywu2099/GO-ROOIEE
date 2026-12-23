/**
 * 前端 API 客户端 —— 对齐 01-API契约与数据模型.md。
 * - 统一请求本站 /api/v1/*，由 next.config.mjs rewrite 转发到后端
 * - 所有写方法自动注入 Idempotency-Key（UUIDv4，同一逻辑操作可复用）
 * - 需鉴权接口自动注入 Bearer token（来自 lib/auth.ts）
 * - 统一解包 { code, message, data, request_id }，非 0 抛 ApiError
 * - 分页参数 page/pageSize(默认 20)，返回 data.items + data.pageMeta
 */

import { getAccessToken } from './auth';
import type {
  AdminListQuery,
  AdminTask,
  AdminUser,
  AdjustLedgerBody,
  ApiResponse,
  AuditLog,
  AuditLogQuery,
  BlindboxCatalog,
  BlindboxCatalogItem,
  BlindboxOpenResult,
  BlindboxOrder,
  BlindboxProgress,
  BlindboxTier,
  CreateExportBody,
  DependencyHealth,
  ErrorResponse,
  EventsSummary,
  EventsSummaryQuery,
  EventTrackBody,
  ExportJob,
  FeatureFlag,
  LedgerAdjustResult,
  LedgerBalance,
  LedgerEntry,
  LedgerQuery,
  LedgerReconcile,
  LoginResult,
  NotificationOutbox,
  NotificationsQuery,
  AcceptResult,
  PageMeta,
  ParticipationState,
  RewardConfigBody,
  SubmissionCreateResult,
  SubmitProofBody,
  Task,
  TaskDetail,
  TaskPatchBody,
  TaskQuery,
  UploadContentType,
  User,
  UserPatchBody,
  UtmReportBody,
  UtmSession,
  UtmSessionsQuery,
} from './types';

export const API_PREFIX = '/api/v1';

/** 写接口幂等键：同一逻辑操作（如重试）复用同一 key，不同操作生成新 key */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: number,
    public readonly status: number,
    public readonly requestId?: string,
    public readonly details?: ErrorResponse['details'],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ListResult<T> {
  items: T[];
  pageMeta: PageMeta;
}

type Method = 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  /** 需要 Bearer token 的接口传 true */
  auth?: boolean;
  /** JSON body；GET 不传 */
  body?: unknown;
  /** query 参数；GET 使用 */
  query?: Record<string, string | number | boolean | undefined>;
  /** 复用幂等键（网络重试时用同一个），不传则自动生成 */
  idempotencyKey?: string;
}

/** 统一底层请求；业务封装（如 lib/submission.ts）复用此函数，保持解包/鉴权/幂等口径一致 */
export async function request<T>(
  method: Method,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers();
  headers.set('Accept', 'application/json');

  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.auth) {
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }
  // 写接口强制 Idempotency-Key（01 §5.1，缺失 → 400 code=10004）
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set(
      'Idempotency-Key',
      options.idempotencyKey ?? newIdempotencyKey(),
    );
  }

  const query = new URLSearchParams();
  Object.entries(options.query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const qs = query.toString();
  const url = `${API_PREFIX}${path}${qs ? `?${qs}` : ''}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError('Connection lost. Your progress is saved.', -1, 0);
  }

  const payload = (await response
    .json()
    .catch(() => null)) as ApiResponse<T> | ErrorResponse | null;

  if (!response.ok || !payload || payload.code !== 0) {
    const err = payload as ErrorResponse | null;
    throw new ApiError(
      err?.message ?? `Request failed (${response.status})`,
      err?.code ?? -1,
      response.status,
      err?.request_id,
      err?.details,
    );
  }

  return (payload as ApiResponse<T>).data as T;
}

/* ------------------------------- auth ------------------------------- */
export const api = {
  register(body: {
    email: string;
    password: string;
    redirect_to: string;
    utm_session_id?: string;
  }) {
    return request<{ user: User; redirect_to: string }>('POST', '/auth/register', {
      body,
    });
  },

  login(body: { email: string; password: string; redirect_to?: string }) {
    return request<LoginResult>('POST', '/auth/login', { body });
  },

  verifyEmail(token: string) {
    return request<{ user: User }>('POST', '/auth/verify-email', {
      body: { token },
    });
  },

  // 60s 冷却由后端 Redis 控制，前端读 429 / code=20004 做倒计时
  resendVerification(email: string) {
    return request<{ accepted: boolean }>('POST', '/auth/resend-verification', {
      body: { email },
    });
  },

  refresh(refreshToken: string) {
    return request<LoginResult>('POST', '/auth/refresh', {
      body: { refresh_token: refreshToken },
    });
  },

  logout() {
    return request<null>('POST', '/auth/logout', { auth: true });
  },

  me() {
    return request<User>('GET', '/auth/me', { auth: true });
  },

  /* ------------------------------- task ------------------------------ */
  listTasks(query: TaskQuery = {}) {
    return request<ListResult<Task>>('GET', '/tasks', {
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20, // 广场冻结 20/页
        status: query.status,
        near: query.near,
        min_points: query.min_points,
        max_points: query.max_points,
        deadline_before: query.deadline_before,
      },
    });
  },

  getTask(id: number) {
    return request<TaskDetail>('GET', `/tasks/${id}`);
  },

  /** Phase 1: 返回当前用户的参与状态，与 Task 全局状态无关 */
  getMyParticipation(id: number) {
    return request<ParticipationState>('GET', `/tasks/${id}/participation`, {
      auth: true,
    });
  },

  acceptTask(id: number, idempotencyKey?: string) {
    return request<AcceptResult>('POST', `/tasks/${id}/accept`, {
      auth: true,
      idempotencyKey,
    });
  },

  /* ---------------------------- submission --------------------------- */
  getUploadUrl(body: {
    task_id: number;
    content_type: UploadContentType;
    sha256: string;
    size_bytes: number;
  }) {
    return request<{
      upload_url: string;
      object_key: string;
      expires_in: number;
      method: string;
    }>('POST', '/submissions/upload-url', { auth: true, body });
  },

  submitProof(body: SubmitProofBody) {
    return request<SubmissionCreateResult>('POST', '/submissions', {
      auth: true,
      body,
    });
  },

  /* ------------------------------ ledger ----------------------------- */
  getBalance() {
    return request<LedgerBalance>('GET', '/ledger/balance', { auth: true });
  },

  getEntries(page = 1, pageSize = 20) {
    return request<ListResult<LedgerEntry>>('GET', '/ledger/entries', {
      auth: true,
      query: { page, pageSize },
    });
  },

  /* ----------------------------- blindbox ---------------------------- */
  getCatalog() {
    return request<{ items: BlindboxCatalogItem[] }>('GET', '/blindbox/catalog');
  },

  getProgress() {
    return request<BlindboxProgress>('GET', '/blindbox/progress', { auth: true });
  },

  // 开箱是典型需幂等操作：并发/网络重试务必传同一个 idempotencyKey
  openBox(tier: 'standard' | 'premium', idempotencyKey?: string) {
    return request<BlindboxOpenResult>('POST', '/blindbox/open', {
      auth: true,
      body: { tier },
      idempotencyKey,
    });
  },

  /* ----------------------------- tracking ---------------------------- */
  reportUtm(body: {
    session_id: string;
    landing_path: string;
    consent_given: boolean;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
  }) {
    return request<{ accepted: boolean }>('POST', '/tracking/utm', { body });
  },
};

/* ============================ W5 API 分组 ============================ */
/** 保留上方 api 对象中的同名方法以兼容 W4 调用，新代码统一使用下列分组。 */

export const ledgerApi = {
  getBalance() {
    return request<LedgerBalance>('GET', '/ledger/balance', { auth: true });
  },

  listEntries(query: LedgerQuery = {}) {
    return request<ListResult<LedgerEntry>>('GET', '/ledger/entries', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        entry_type: query.entry_type,
      },
    });
  },

  reconcile() {
    return request<LedgerReconcile>('GET', '/ledger/reconcile', { auth: true });
  },
};

export const blindboxApi = {
  /** 公开接口：奖池概率必须在消费前明示 */
  catalog() {
    return request<BlindboxCatalog>('GET', '/blindbox/catalog');
  },

  progress() {
    return request<BlindboxProgress>('GET', '/blindbox/progress', { auth: true });
  },

  /** 开箱：重试同一操作务必复用同一个 key，避免重复扣分 */
  open(tier: BlindboxTier, idempotencyKey?: string) {
    return request<BlindboxOpenResult>('POST', '/blindbox/open', {
      auth: true,
      body: { tier },
      idempotencyKey,
    });
  },

  orders(page = 1, pageSize = 20) {
    return request<ListResult<BlindboxOrder>>('GET', '/blindbox/orders', {
      auth: true,
      query: { page, pageSize },
    });
  },
};

export const adminApi = {
  listTasks(query: AdminListQuery = {}) {
    return request<ListResult<AdminTask>>('GET', '/admin/tasks', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        status: query.status,
      },
    });
  },

  patchTask(taskId: number, body: TaskPatchBody, idempotencyKey?: string) {
    return request<AdminTask>('PATCH', `/admin/tasks/${taskId}`, {
      auth: true,
      body,
      idempotencyKey,
    });
  },

  listUsers(query: AdminListQuery = {}) {
    return request<ListResult<AdminUser>>('GET', '/admin/users', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        status: query.status,
      },
    });
  },

  patchUser(userId: number, body: UserPatchBody, idempotencyKey?: string) {
    return request<AdminUser>('PATCH', `/admin/users/${userId}`, {
      auth: true,
      body,
      idempotencyKey,
    });
  },

  adjustLedger(body: AdjustLedgerBody, idempotencyKey?: string) {
    return request<LedgerAdjustResult>('POST', '/admin/ledger/adjust', {
      auth: true,
      body,
      idempotencyKey,
    });
  },

  saveReward(body: RewardConfigBody, idempotencyKey?: string) {
    return request<BlindboxCatalogItem>('POST', '/admin/blindbox/rewards', {
      auth: true,
      body,
      idempotencyKey,
    });
  },

  createExport(body: CreateExportBody, idempotencyKey?: string) {
    return request<ExportJob>('POST', '/admin/exports', {
      auth: true,
      body,
      idempotencyKey,
    });
  },

  getExport(jobId: string) {
    return request<ExportJob>('GET', `/admin/exports/${encodeURIComponent(jobId)}`, {
      auth: true,
    });
  },

  auditLogs(query: AuditLogQuery = {}) {
    return request<ListResult<AuditLog>>('GET', '/admin/audit-logs', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        action: query.action,
        actor_id: query.actor_id,
        from: query.from,
        to: query.to,
      },
    });
  },

  /* --------------------- W6 · 后台可观测 --------------------- */
  utmSessions(query: UtmSessionsQuery = {}) {
    return request<ListResult<UtmSession>>('GET', '/admin/utm-sessions', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        utm_campaign: query.utm_campaign,
      },
    });
  },

  eventsSummary(query: EventsSummaryQuery = {}) {
    return request<EventsSummary>('GET', '/admin/events/summary', {
      auth: true,
      query: {
        event_name: query.event_name,
        from: query.from,
        to: query.to,
      },
    });
  },

  notifications(query: NotificationsQuery = {}) {
    return request<ListResult<NotificationOutbox>>('GET', '/admin/notifications', {
      auth: true,
      query: {
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
        status: query.status,
        channel: query.channel,
      },
    });
  },

  featureFlags() {
    return request<{ items: FeatureFlag[] }>('GET', '/admin/feature-flags', {
      auth: true,
    });
  },

  patchFeatureFlag(key: string, enabled: boolean) {
    return request<FeatureFlag>(
      'PATCH',
      `/admin/feature-flags/${encodeURIComponent(key)}`,
      { auth: true, body: { enabled } },
    );
  },
};

/* ============================ W6 API 分组 ============================ */

/** 任务联调分组：与既有 api 对象同口径，供 W6 页面统一调用 */
export const taskApi = {
  listTasks(query: TaskQuery = {}) {
    return api.listTasks(query);
  },
  getTask(id: number) {
    return api.getTask(id);
  },
  acceptTask(id: number, idempotencyKey?: string) {
    return api.acceptTask(id, idempotencyKey);
  },
  getParticipation(id: number) {
    return api.getMyParticipation(id);
  },
};

/** 埋点上报：公开端点，无需登录；写请求由 request() 自动注入 Idempotency-Key */
export const trackingApi = {
  reportUtm(body: UtmReportBody) {
    return request<{ accepted: boolean }>('POST', '/tracking/utm', { body });
  },
  track(body: EventTrackBody) {
    return request<{ accepted: boolean }>('POST', '/events', { body });
  },
};

/** 系统健康：公开端点，无需 admin */
export const systemApi = {
  dependencies() {
    return request<{ items: DependencyHealth[] }>('GET', '/health/dependencies');
  },
};

export default api;
