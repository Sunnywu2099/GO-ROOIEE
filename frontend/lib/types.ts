/**
 * 类型对齐 01-API契约与数据模型.md §1.1 components.schemas / §2 各接口。
 * 页面已接真实 API；文件末尾的 mock 数据保留为「零后端/接口不可用」时的首屏降级值，
 * 同时承担展示皮肤（emoji / 渐变 / 距离）与 editorial 内容的索引，见 lib/content.ts。
 */

/* ------------------------------ 枚举 ------------------------------ */
export type TaskStatus =
  | 'draft'
  | 'pending_review'
  | 'open'
  | 'in_progress'
  | 'completed'
  | 'rejected'
  | 'cancelled';

/** Phase 1: 个人参与状态，与 Task.status（公共发布状态）完全解耦 */
export type ParticipationStatus =
  | 'accepted'
  | 'in_progress'
  | 'submitted'
  | 'completed'
  | 'rejected'
  | 'cancelled';

export type UserStatus =
  | 'pending_verification'
  | 'active'
  | 'suspended'
  | 'anonymized';

export type UserRole = 'user' | 'reviewer' | 'admin';

export type BlindboxRarity = 'common' | 'rare' | 'epic' | 'legendary';

/* ------------------------------ Schema ------------------------------ */
export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface User {
  id: number;
  email: string;
  display_name: string | null;
  status: UserStatus;
  role: UserRole;
  email_verified: boolean;
  registration_country: string;
  created_at: string;
}

export interface Task {
  id: number;
  creator_id: number;
  title: string;
  description: string;
  location: GeoPoint;
  location_name: string;
  reward_points: number;
  status: TaskStatus;
  deadline_at: string;
  accept_count: number;
  max_acceptants: number;
  created_at: string;
}

/** GET /tasks/{id} 在 Task 基础上多返回剩余名额（历史字段，不再用于判断个人参与） */
export interface TaskDetail extends Task {
  remaining_slots: number;
}

/** Phase 1: GET /tasks/{id}/participation 与 POST /tasks/{id}/accept 的参与对象 */
export interface TaskParticipation {
  id: number;
  task_id: number;
  user_id: number;
  status: ParticipationStatus;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ParticipationState {
  task_id: number;
  participating: boolean;
  participation: TaskParticipation | null;
}

export interface AcceptResult {
  task_id: number;
  /** Phase 1 起为个人参与状态（旧版本是 Task 全局 in_progress） */
  status: ParticipationStatus | string;
  deadline_at: string;
  participation: TaskParticipation;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorDetail {
  field: string;
  reason: string;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  request_id: string;
  data: T | null;
}

export interface ErrorResponse {
  code: number;
  message: string;
  request_id: string;
  details?: ApiErrorDetail[];
}

export interface LoginResult {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: User;
  redirect_to: string;
}

export interface LedgerBalance {
  available_points: number;
  frozen_points: number;
  total_points: number;
}

export interface LedgerEntry {
  id: number;
  entry_type: LedgerEntryType;
  amount: number;
  balance_after: number;
  status: LedgerEntryStatus;
  reference: string;
  memo?: string | null;
  created_at: string;
}

export interface BlindboxProgress {
  available_points: number;
  next_tier_points: number;
  progress_percent: number;
  monthly_opened: number;
}

export interface BlindboxCatalogItem {
  reward_code: string;
  name: string;
  rarity: BlindboxRarity;
  probability: number;
  cost_points: number;
}

export interface BlindboxOpenResult {
  order_id: number;
  tier?: BlindboxTier;
  reward_code: string;
  rarity: BlindboxRarity;
  cost_points: number;
  ledger_entry_id: number;
}

/* =========================== W5 · ledger / blindbox / admin =========================== */

/* ------------------------------ 积分账本 ------------------------------ */
export type LedgerEntryType =
  | 'earn_task'
  | 'spend_blindbox'
  | 'freeze'
  | 'unfreeze'
  | 'reverse'
  | 'admin_adjust'
  | 'gdpr_reversal';

export type LedgerEntryStatus = 'available' | 'frozen' | 'reversed';

/** POST /ledger/entries 请求体（内部记账接口，C 端不直接暴露入口） */
export interface LedgerPost {
  user_id: number;
  entry_type: LedgerEntryType;
  amount: number;
  reference_type: 'submission' | 'blindbox' | 'gdpr' | 'admin' | 'ledger';
  reference_id: number;
  memo?: string | null;
}

/** POST /ledger/{entry_id}/reverse 请求体（内部记账接口） */
export interface Reverse {
  reason: 'gdpr_delete' | 'admin_correction';
}

export interface LedgerReconcile {
  ledger_sum: number;
  materialized_balance_sum: number;
  difference: number;
  checked_at: string;
  available_ledger_sum?: number | null;
  available_balance_sum?: number | null;
}

export interface LedgerQuery {
  page?: number;
  pageSize?: number;
  entry_type?: LedgerEntryType | string;
}

/* ------------------------------ 虚拟盲盒 ------------------------------ */
export type BlindboxTier = 'standard' | 'premium';

export interface BlindboxCosts {
  standard: number;
  premium: number;
}

/**
 * GET /blindbox/catalog。契约文档只声明 items；
 * 后端实现额外返回 costs（tier → 消耗分值），故声明为可选并优先使用。
 */
export interface BlindboxCatalog {
  items: BlindboxCatalogItem[];
  costs?: BlindboxCosts;
}

/**
 * GET /blindbox/orders。后端 to_order_dict 返回 order_id，
 * schema 文档声明 id/status/created_at，两组字段同时兼容，展示时按可用字段回退。
 */
export interface BlindboxOrder {
  order_id?: number;
  id?: number;
  tier: BlindboxTier | string;
  reward_code: string;
  rarity: BlindboxRarity | string;
  cost_points: number;
  ledger_entry_id?: number | null;
  status?: string;
  created_at?: string;
}

/* ------------------------------ 运营后台 ------------------------------ */
export interface AdminTask {
  id: number;
  title: string;
  status: TaskStatus;
  featured: boolean;
  reward_points: number;
  creator_id: number;
}

export interface AdminUser {
  id: number;
  email: string;
  status: UserStatus;
  role: UserRole;
  available_points: number;
  frozen_points: number;
}

export interface AuditLog {
  id: number;
  actor_id: number | null;
  actor_type: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  request_id: string | null;
  created_at: string;
}

export type ExportResource = 'tasks' | 'users' | 'ledger' | 'verifications';

export interface ExportJob {
  job_id: string;
  status: string;
  resource: ExportResource | string;
  download_url?: string | null;
  created_at?: string | null;
}

export interface AdminListQuery {
  page?: number;
  pageSize?: number;
  status?: string;
}

export interface AuditLogQuery extends AdminListQuery {
  action?: string;
  actor_id?: number;
  from?: string;
  to?: string;
}

export interface TaskPatchBody {
  status?: TaskStatus;
  featured?: boolean;
}

export interface UserPatchBody {
  status?: Extract<UserStatus, 'active' | 'suspended'>;
  role?: UserRole;
}

export interface AdjustLedgerBody {
  user_id: number;
  amount: number;
  reason: string;
}

export interface LedgerAdjustResult {
  user_id: number;
  amount: number;
  ledger_entry_id: number;
  available_points: number;
  total_points: number;
}

export interface RewardConfigBody {
  reward_code: string;
  name: string;
  rarity: BlindboxRarity;
  probability: number;
  cost_points: number;
}

export interface CreateExportBody {
  resource: ExportResource;
  filters?: Record<string, string | number | boolean>;
}

/* -------------------- submission / verification（§2.3 / §2.4） -------------------- */
export type UploadContentType = 'image/jpeg' | 'image/heic' | 'image/png';

/** 状态机显式枚举，对齐 §3.1 submission_status */
export type SubmissionStatus =
  | 'uploading'
  | 'submitted'
  | 'verifying'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'resubmit_allowed';

export type VerificationDecision = 'auto_approve' | 'manual' | 'reject';

/** §1.1 RiskFlag；detail 为各层判据快照 */
export interface RiskFlag {
  layer: string;
  score: number;
  detail?: Record<string, unknown> | string | null;
}

/** §1.1 VerificationResult；flags 兼容数组 schema 与 JSONB 对象快照两种返回形态 */
export interface VerificationResult {
  total_score: number;
  decision: VerificationDecision;
  flags: RiskFlag[] | Record<string, unknown>;
  review_decision?: 'approve' | 'reject' | null;
}

/** A-6 Web 端设备信号：无 mock 检测能力，显式上报 false/空包名录 */
export interface DeviceSignals {
  platform: 'web' | 'ios' | 'android';
  is_from_mock_provider: boolean;
  mock_app_packages: string[];
  accuracy?: number;
  https?: boolean;
}

export interface UploadUrlResult {
  upload_url: string;
  object_key: string;
  expires_in: number;
  method: string;
}

export interface SubmitProofBody {
  task_id: number;
  object_key: string;
  gps: GeoPoint;
  gps_accuracy_m?: number;
  text_content: string;
  client_submitted_at: string;
  device_signals: DeviceSignals;
}

export interface SubmissionCreateResult {
  submission_id: number;
  attempt: number;
  status: SubmissionStatus;
}

export interface SubmissionDetail {
  submission_id: number;
  status: SubmissionStatus;
  attempt: number;
  verification: VerificationResult | null;
}

export interface TaskQuery {
  page?: number;
  pageSize?: number;
  status?: TaskStatus;
  near?: string;
  min_points?: number;
  max_points?: number;
  deadline_before?: string;
}

/* --------------------------- 前端展示扩展 --------------------------- */
/** mock 卡片扩展字段：距离/emoji/封面渐变仅用于 Sprint1 展示，非 API schema */
export interface MockTask extends Task {
  distance_km: number;
  emoji: string;
  coverTone: string;
}

/* ------------------------------ Mock ------------------------------ */
// TODO 接真实 API：把下列 mock 数组替换为 lib/api.ts 的调用结果。
const daysFromNow = (days: number): string =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

export const MOCK_TASKS: MockTask[] = [
  {
    id: 9001,
    creator_id: 101,
    title: "Eat the city's best burger",
    description:
      'Find the juiciest burger in town, take a live photo at the spot and tell us what made it special.',
    location: { lat: 37.7749, lng: -122.4194 },
    location_name: 'Mission District, San Francisco',
    reward_points: 80,
    status: 'open',
    deadline_at: daysFromNow(3),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-1),
    distance_km: 2.1,
    emoji: '🍔',
    coverTone: 'from-orange-400 to-rose-400',
  },
  {
    id: 9002,
    creator_id: 102,
    title: 'Sunset hike at Twin Peaks',
    description:
      'Reach the summit before sunset and capture the skyline glowing orange. Live photo only.',
    location: { lat: 37.7544, lng: -122.4477 },
    location_name: 'Twin Peaks, San Francisco',
    reward_points: 120,
    status: 'open',
    deadline_at: daysFromNow(6),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-2),
    distance_km: 4.8,
    emoji: '🌆',
    coverTone: 'from-amber-400 to-purple-500',
  },
  {
    id: 9003,
    creator_id: 103,
    title: 'Find the hidden espresso bar',
    description:
      'Track down the tiny espresso bar behind the alley door and snap your first sip.',
    location: { lat: 37.7999, lng: -122.4056 },
    location_name: 'Financial District, San Francisco',
    reward_points: 60,
    status: 'open',
    deadline_at: daysFromNow(1),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-1),
    distance_km: 1.3,
    emoji: '☕',
    coverTone: 'from-amber-500 to-orange-600',
  },
  {
    id: 9004,
    creator_id: 101,
    title: 'Sunset kayak at Marina Green',
    description:
      'Paddle for 30 minutes at golden hour and share the skyline from the water.',
    location: { lat: 37.8087, lng: -122.433 },
    location_name: 'Marina Green, San Francisco',
    reward_points: 120,
    status: 'open',
    deadline_at: daysFromNow(5),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-3),
    distance_km: 3.2,
    emoji: '🛶',
    coverTone: 'from-sky-400 to-teal-500',
  },
  {
    id: 9005,
    creator_id: 104,
    title: 'Hunt the Mission murals',
    description:
      'Photograph three street murals on one block and describe the story behind your favorite.',
    location: { lat: 37.7599, lng: -122.4148 },
    location_name: 'Mission District, San Francisco',
    reward_points: 90,
    status: 'open',
    deadline_at: daysFromNow(4),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-1),
    distance_km: 2.7,
    emoji: '🎨',
    coverTone: 'from-fuchsia-500 to-orange-400',
  },
  {
    id: 9006,
    creator_id: 105,
    title: 'Slurp a tonkotsu bowl',
    description:
      'Find a ramen spot with a 20-minute queue, order the tonkotsu and rate the broth.',
    location: { lat: 37.7879, lng: -122.4074 },
    location_name: 'SoMa, San Francisco',
    reward_points: 70,
    status: 'open',
    deadline_at: daysFromNow(2),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-2),
    distance_km: 1.9,
    emoji: '🍜',
    coverTone: 'from-rose-400 to-amber-500',
  },
  {
    id: 9007,
    creator_id: 102,
    title: 'Golden Gate at blue hour',
    description:
      'Catch the bridge right after sunset when the sky turns deep blue. Share your wide shot.',
    location: { lat: 37.8199, lng: -122.4783 },
    location_name: 'Golden Gate Park, San Francisco',
    reward_points: 100,
    status: 'open',
    deadline_at: daysFromNow(7),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-4),
    distance_km: 5.4,
    emoji: '📸',
    coverTone: 'from-blue-500 to-indigo-600',
  },
  {
    id: 9008,
    creator_id: 106,
    title: 'Dig for rare vinyl',
    description:
      'Visit a record store, flip through the crates and photo the coolest cover you find.',
    location: { lat: 37.7666, lng: -122.4215 },
    location_name: 'Hayes Valley, San Francisco',
    reward_points: 110,
    status: 'open',
    deadline_at: daysFromNow(6),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-2),
    distance_km: 3.6,
    emoji: '🎧',
    coverTone: 'from-violet-500 to-cyan-500',
  },
  {
    id: 9009,
    creator_id: 102,
    title: 'Rooftop dawn chorus',
    description:
      'Reach a high open spot before sunrise, wait for first light and capture the city waking up.',
    location: { lat: 37.7925, lng: -122.4021 },
    location_name: 'Nob Hill, San Francisco',
    reward_points: 130,
    status: 'open',
    deadline_at: daysFromNow(4),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-3),
    distance_km: 2.4,
    emoji: '🌅',
    coverTone: 'from-lime-300 to-emerald-400',
  },
  {
    id: 9010,
    creator_id: 104,
    title: 'The last bookstore staircase',
    description:
      'Find the staircase, look up and photograph the shape of the place rather than the shelves.',
    location: { lat: 37.7868, lng: -122.4105 },
    location_name: 'Union Square, San Francisco',
    reward_points: 75,
    status: 'open',
    deadline_at: daysFromNow(5),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-1),
    distance_km: 1.6,
    emoji: '📚',
    coverTone: 'from-amber-300 to-yellow-500',
  },
  {
    id: 9011,
    creator_id: 105,
    title: 'Ferry building taste tour',
    description:
      'Build a three-stop tasting route along the waterfront: something warm, something cold, something new.',
    location: { lat: 37.7955, lng: -122.3937 },
    location_name: 'Embarcadero, San Francisco',
    reward_points: 95,
    status: 'open',
    deadline_at: daysFromNow(3),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-2),
    distance_km: 2.9,
    emoji: '🥟',
    coverTone: 'from-emerald-300 to-teal-500',
  },
  {
    id: 9012,
    creator_id: 106,
    title: 'Night market lantern hunt',
    description:
      'Follow the lantern-lit stretch after dark, walk its full length and shoot the moment it feels most alive.',
    location: { lat: 37.7989, lng: -122.4071 },
    location_name: 'Chinatown, San Francisco',
    reward_points: 125,
    status: 'open',
    deadline_at: daysFromNow(2),
    accept_count: 0,
    max_acceptants: 1,
    created_at: daysFromNow(-1),
    distance_km: 1.8,
    emoji: '🏮',
    coverTone: 'from-rose-500 to-fuchsia-600',
  },
];

export const MOCK_USER: User = {
  id: 101,
  email: 'explorer@example.com',
  display_name: 'Alex Explorer',
  status: 'active',
  role: 'user',
  email_verified: true,
  registration_country: 'US',
  created_at: daysFromNow(-90),
};

export const MOCK_BALANCE: LedgerBalance = {
  available_points: 240,
  frozen_points: 0,
  total_points: 240,
};

export const MOCK_BLIND_PROGRESS: BlindboxProgress = {
  available_points: 240,
  next_tier_points: 300,
  progress_percent: 80,
  monthly_opened: 0,
};

/** 概率明示对齐 02 §4.5：Common 70% · Rare 25% · Epic 5% */
export const MOCK_CATALOG: BlindboxCatalogItem[] = [
  {
    reward_code: 'sticker_pack_sf',
    name: 'SF Sticker Pack',
    rarity: 'common',
    probability: 0.7,
    cost_points: 100,
  },
  {
    reward_code: 'cafe_voucher',
    name: 'Cafe Voucher',
    rarity: 'rare',
    probability: 0.25,
    cost_points: 100,
  },
  {
    reward_code: 'sunset_print',
    name: 'Sunset Art Print',
    rarity: 'epic',
    probability: 0.05,
    cost_points: 100,
  },
];

export const MOCK_LEDGER: LedgerEntry[] = [
  {
    id: 55001,
    entry_type: 'earn_task',
    amount: 80,
    balance_after: 240,
    status: 'available',
    reference: 'submission:7001',
    created_at: daysFromNow(-2),
  },
  {
    id: 55000,
    entry_type: 'earn_task',
    amount: 160,
    balance_after: 160,
    status: 'available',
    reference: 'submission:7000',
    created_at: daysFromNow(-6),
  },
];

/* =========================== W6 · 埋点 / 归因 / 可观测 =========================== */

/** POST /events 白名单（团长冻结，事件名不得改名） */
export type TrackedEventName =
  | 'landing_view'
  | 'landing_click'
  | 'video_complete'
  | 'register_completed'
  | 'task_published'
  | 'task_viewed'
  | 'task_accepted'
  | 'submission_submitted'
  | 'submission_approved'
  | 'blindbox_opened';

/** POST /tracking/utm 请求体 */
export interface UtmReportBody {
  session_id: string;
  landing_path: string;
  consent_given: boolean;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  user_id?: number;
}

/** POST /events 请求体 */
export interface EventTrackBody {
  event_name: TrackedEventName;
  consent_given: boolean;
  session_id?: string;
  user_id?: number;
  properties?: Record<string, unknown>;
}

/** GET /admin/utm-sessions item */
export interface UtmSession {
  id: number;
  session_id: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  landing_path: string;
  consent_given: boolean;
  user_id: number | null;
  created_at: string;
}

export interface UtmSessionsQuery {
  page?: number;
  pageSize?: number;
  utm_campaign?: string;
}

/** GET /admin/events/summary */
export interface EventsSummaryItem {
  event_name: string;
  count: number;
}

export interface EventsSummary {
  items: EventsSummaryItem[];
  north_star: { event_name: string; count: number };
}

export interface EventsSummaryQuery {
  event_name?: string;
  from?: string;
  to?: string;
}

/** GET /admin/notifications item（通知 outbox） */
export interface NotificationOutbox {
  id: number;
  channel: string;
  template: string;
  recipient: string;
  status: string;
  provider: string;
  created_at: string;
}

export interface NotificationsQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  channel?: string;
}

/** GET /admin/feature-flags item + PATCH 返回值 */
export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description: string;
}

/** GET /health/dependencies item（公开） */
export interface DependencyHealth {
  name: string;
  configured: boolean;
  enabled: boolean;
  status: 'ok' | 'degraded';
  note: string;
}

/**
 * 真实 GET /tasks 返回 Task（无 emoji/distance_km/coverTone），而卡片 JSX 依赖这些
 * 展示扩展字段。联调时把真实任务覆盖到 mock 展示骨架上：真实数据可见、卡片视觉零改动。
 */
export function toDisplayTask(task: Task, index: number): MockTask {
  const skin = MOCK_TASKS[index % MOCK_TASKS.length];
  return {
    ...task,
    distance_km: skin.distance_km,
    emoji: skin.emoji,
    coverTone: skin.coverTone,
  };
}
