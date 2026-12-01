# ROOIEE Frontend · Sprint1 骨架 + W5 真实 API 对接

Next.js App Router + TypeScript + Tailwind CSS + React 18。品牌 **ROOIEE**（内部代号 `questly` 保留）。

W4 完成身份/任务/提交/审核页面；**W5 已对接后端 ledger / blindbox / admin 三模块的真实 API**。盲盒、积分账本、运营后台全部走 `/api/v1/*`，不再使用 mock 数据。

## 启动

```bash
npm install
cp .env.local.example .env.local   # 可选：后端地址，默认 http://localhost:8000
npm run dev                        # http://localhost:3000
```

其他脚本：`npm run build`、`npm run start`、`npm run lint`、`npm run typecheck`（= `tsc --noEmit`）。

> 浏览器请求本站 `/api/v1/*`，由 `next.config.mjs` rewrite 转发到后端。未登录访问需鉴权接口会返回 401/403；首页仍保留 W4 的本地展示数据。

## 目录与职责

```
frontend/
├── app/
│   ├── layout.tsx              根布局 + 全局 Header/Footer + data-theme="quest"
│   ├── globals.css             视觉令牌（:root + quest/landing/console 三套）
│   ├── page.tsx                P-01 首页（W4 展示骨架）
│   ├── tasks/…                 P-02/P-03 任务广场与详情
│   ├── publish/page.tsx        P-04 发布任务
│   ├── login/page.tsx          P-12 登录/注册
│   ├── profile/page.tsx        P-08 个人中心：真实身份 + 盲盒进度 + 积分账本
│   ├── blindbox/page.tsx       P-07 虚拟盲盒：真实奖池/进度/开箱/订单
│   └── admin/                  W5 运营后台（console 主题 + admin 角色校验）
│       ├── layout.tsx          侧边导航 + 权限门禁
│       ├── page.tsx            重定向到 /admin/tasks
│       ├── tasks/page.tsx      任务管理：筛选/上架下架/推荐开关
│       ├── users/page.tsx      用户管理：筛选/封禁解封/角色变更
│       ├── points/page.tsx     积分管理：对账总览 + 人工调整
│       ├── rewards/page.tsx    盲盒奖池：概率配置 + 新增/编辑
│       └── exports/page.tsx    导出任务轮询 + 审计日志检索
├── components/
│   ├── Header.tsx              登录后加"我的积分"，admin 加"运营后台"
│   ├── LedgerPanel.tsx         可复用积分账本（余额 + 类型筛选 + 分页流水）
│   └── admin/DataTable.tsx     后台通用表格 / 分页器 / 状态徽标
└── lib/
    ├── types.ts                对齐后端契约的 TS 类型（含 W5 ledger/blindbox/admin DTO）
    ├── api.ts                  fetch 封装 + api / ledgerApi / blindboxApi / adminApi
    └── auth.ts                 token 与 returnTo 存取
```

## W5 API 对接清单

所有请求经 `lib/api.ts` 的 `request<T>()`：Bearer 注入、统一解包 `{code,message,request_id,data}`、非 0 抛 `ApiError`、写接口自动生成 `Idempotency-Key`（`crypto.randomUUID()`）。

| 分组 | 方法 | 接口 | 前端用途 |
|------|------|------|----------|
| `ledgerApi` | `getBalance` | `GET /ledger/balance` | 个人页可用/冻结/总积分 |
| | `listEntries` | `GET /ledger/entries` | 流水分页 + 类型筛选 |
| | `reconcile` | `GET /ledger/reconcile` | 后台积分对账总览 |
| `blindboxApi` | `catalog` | `GET /blindbox/catalog` | 奖池概率表（公开） |
| | `progress` | `GET /blindbox/progress` | 积分进度 + 月开箱次数 |
| | `open` | `POST /blindbox/open` | 开箱（standard/premium，幂等） |
| | `orders` | `GET /blindbox/orders` | 开箱记录 |
| `adminApi` | `listTasks` / `patchTask` | `/admin/tasks` | 任务上架下架/推荐 |
| | `listUsers` / `patchUser` | `/admin/users` | 用户封禁/角色变更 |
| | `adjustLedger` | `POST /admin/ledger/adjust` | 人工调整积分 |
| | `saveReward` | `POST /admin/blindbox/rewards` | 奖池配置 |
| | `createExport` / `getExport` | `/admin/exports` | 导出 + 轮询下载（带 token 的 CSV） |
| | `auditLogs` | `GET /admin/audit-logs` | 审计检索（action/actor_id/from/to） |

错误码处理：盲盒 `60001` → 积分不足引导任务广场；`60002` → 本月 2 次上限提示；后台 `403` → 无权限提示。重试同一写操作复用同一个 `Idempotency-Key`。

## 与后端实现的字段差异（兼容裁决）

1. `GET /blindbox/catalog` 契约文档只声明 `items`，后端实现额外返回 `costs:{standard,premium}`。类型声明为可选 `costs`，前端优先使用真实返回值，缺失时按 `items[0].cost_points` 及 premium×2.5 回退。
2. `GET /blindbox/orders` 后端 `to_order_dict` 返回 `order_id`，schema 文档声明 `id/status/created_at`。类型同时兼容两组字段，展示时按可用字段回退。
3. `lib/api.ts` 的 W4 `api` 对象保留同名 `getBalance/getCatalog/...` 方法以兼容旧调用，新代码统一使用三个分组对象。

## 已知偏差（上报团长，不私自改上游结论）

Sprint1 目录按团长派发：`/publish`（IA 为 `/tasks/new`）、`/profile`（IA 为 `/me`）。
首页 `app/page.tsx` 仍为 W4 展示骨架，未在本次 W5 改造范围内。

## 下一步

登录流程目前仍是骨架 token（`app/login/page.tsx`），真实 JWT 后 admin 角色将由 `api.me()` 自动识别；届时可移除所有骨架级占位逻辑。

## W6 前端联调（真实 API 数据源 / 归因 / 埋点 / 可观测）

### 埋点 SDK 与 Cookie 同意（合规硬前置）

- `lib/analytics.ts`：零新增依赖、纯 TS、SSR 安全（`typeof window === 'undefined'` 直接返回）。
  - `getSessionId()` 读写 `localStorage["rooiee_sid"]`（`crypto.randomUUID()`）；`hasConsent()` / `setConsent(v)` 读写 `rooiee_consent`；`hasConsentDecision()` 判断用户是否已做过选择。
  - `reportUtm()` 解析 `utm_source/medium/campaign/term/content` + `landing_path`，**仅在已同意时** `POST /tracking/utm`。
  - `track(eventName, properties?)` **仅在已同意时** `POST /events`；事件名受 `TrackedEventName` 白名单约束；失败 `.catch(() => {})` 静默，绝不阻塞 UI、不产生 unhandled rejection。
  - `getUtmSessionId()` 供注册回传 `utm_session_id`（未同意返回 `undefined`，不给未授权会话建立归因关联）。
- `components/CookieConsent.tsx` 挂在 `app/layout.tsx`：固定底部的克制同意条。Accept → 存 `true` → 补发 `reportUtm()` + `track('landing_view')`；「仅必要」→ 只存 `false`，不发任何埋点。状态持久化，做过选择后不再出现。
- **未同意前不发任何 `/tracking/utm`、`/events` 请求**。

### 真实 API 数据源（技术债⑨）

| 页面 | 改动 |
|------|------|
| `app/page.tsx` | 任务卡片渲染数组换成 `GET /tasks` 前 3 条的 state，`MOCK_TASKS` 作首屏/降级值；盲盒进度沿用 `MOCK_BLIND_PROGRESS` 静态占位，**不请求需登录的 `/blindbox/progress`**（游客会 401）。布局 / className / 动效 / 文案零改动 |
| `app/tasks/page.tsx` | `taskApi.listTasks()` 优先，失败降级 `MOCK_TASKS`；筛选、分页、四态 UI 不变 |
| `app/tasks/[id]/page.tsx` | `taskApi.getTask(id)` 优先，失败降级 MOCK；`track('task_viewed', {task_id})` |
| `app/tasks/[id]/submit/page.tsx` | 保留「真实接口优先 + mock 降级」，提交成功回调补 `track('submission_submitted', {task_id})` |
| `app/blindbox/page.tsx` | 开箱成功补 `track('blindbox_opened', {tier, reward_code})` |
| `app/login/page.tsx` | 注册回传 `utm_session_id = getUtmSessionId()`，注册登录成功后 `track('register_completed')`；一键演示账号功能不变 |
| 首页 CTA / Hero | 点击补 `track('landing_click', {target})`（只加 onClick） |

裁决说明：

1. `GET /tasks` 契约描述含 `category`，但 W3 后端 `app/modules/task/router.py` 与现有 `lib/api.ts` 均无该参数。按「不破坏现有构建」原则沿用既有 `page/pageSize/status/near/min_points/max_points/deadline_before`，未新增 `category`。
2. 真实 `Task` 无 `emoji/distance_km/coverTone`，而 `TaskCard` 与首页卡片 JSX 依赖这些展示字段。故用 `toDisplayTask()` 把真实任务覆盖到 mock 展示骨架上：真实数据（标题/积分/地点/截止/id）可见，卡片视觉零改动。

### 后台可观测页

`app/admin/observability/page.tsx`（侧边导航加「可观测」入口），沿用 `DataTable` / `quest-card` 后台风格：

- 第三方依赖健康：`GET /health/dependencies`（公开），degraded 用醒目标签。
- Feature Flags：`GET /admin/feature-flags` + `PATCH /admin/feature-flags/{key}` 开关；`Idempotency-Key` 由 `request()` 自动注入。
- 埋点与北极星：`GET /admin/events/summary`，高亮 `north_star.count`（审核通过提交数）。
- utm 归因：`GET /admin/utm-sessions` 表格，支持 `utm_campaign` 筛选与分页。
- 通知 outbox：`GET /admin/notifications` 表格，degraded 状态高亮。

新增 API 分组：`taskApi`、`trackingApi.{reportUtm, track}`、`systemApi.dependencies`，以及 `adminApi.{utmSessions, eventsSummary, notifications, featureFlags, patchFeatureFlag}`；对应类型见 `lib/types.ts` 的 W6 段。所有写接口仍由 `request()` 自动注入 `Idempotency-Key`，admin 接口自动注入 Bearer token。
