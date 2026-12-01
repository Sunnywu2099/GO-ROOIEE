# ROOIEE · 本地可运行的完整网站

> 出品：全栈智造专家团｜更新：2026-12-02
> 状态：**W3–W6 全部完成 + 内容收口**；后端 **110 测试全绿**、前端 **19 路由 0 error**。
> 本轮定位：**零外部接入、生产构建、内容齐全**。开发工具 Cursor，仓库 `Sunnywu2099/GO-ROOIEE`。

---

## 一、这一版做了什么

创始人诉求是「先不接任何东西，只需要一个性能好且内容齐全的网站」。按**保留轻后端**方案收敛：

| 维度 | 之前 | 现在 |
|------|------|------|
| 运行方式 | `next dev`（开发模式，未压缩、带热重载） | `next build` + `next start`（生产模式） |
| 外部接入 | 三个 P0 账号待接、通知 worker / 埋点后端待接 | **全部不接**，适配器保持 stub / `degraded` |
| 内容 | 8 条占位任务、功能页骨架、无内容页 | 12 条完整任务卡 + 品牌/FAQ/信任内容层 + 2 个静态内容页 |
| 状态覆盖 | 部分页面有四态 | 全局 loading / error / not-found + 数据四态 |
| 首屏 | 广场/详情先出骨架或空态 | **静态 HTML 直接输出完整内容**，真实 API 到达后静默替换 |
| 动效 | 每个组件各自监听 matchMedia、滚动 setState | 共享订阅 + 共享 IntersectionObserver + rAF 直写 DOM |

FastAPI + SQLite 的 M2 闭环（提交 → 审核 → 发积分 → 开箱 → 对账差异 = 0）与运营后台**完整保留**，数据持久化不丢。

---

## 二、目录结构

```
questly/
├── start.sh                  # 一键启动（迁移 + 幂等演示数据 + 生产构建 + 前后端同起）
├── backend/                  # FastAPI：identity/task/submission/verification/ledger/blindbox/admin/tracking/events/flags
│   ├── .venv/                # 本地 Python venv（不入库）
│   ├── .env                  # 本地配置（不入库）
│   ├── scripts/seed_demo.py  # 幂等演示数据
│   └── migrations/           # 0001 → 0004（13 张表）
├── frontend/
│   ├── lib/content.ts        # 【本轮新增】统一内容层：任务文案 / FAQ / 品牌叙事 / 奖池概率
│   ├── lib/types.ts          # API 类型 + 12 条 MOCK_TASKS（首屏/降级展示皮肤）
│   ├── app/about/            # 【本轮新增】品牌故事页（force-static，零页面 JS）
│   ├── app/faq/              # 【本轮新增】FAQ 页（force-static + FAQPage JSON-LD）
│   ├── app/{loading,error,not-found}.tsx  # 【本轮新增】全局兜底态
│   ├── app/admin/            # 运营后台六页 + observability
│   ├── components/playground/{Motion,Geometry}.tsx  # 动效与 3D 几何原语
│   └── .env.local            # API 代理目标（不入库）
├── .vscode/ · .cursorrules   # Cursor 解释器 / 调试 / 项目约定
└── README.md
```

---

## 三、一键启动（推荐）

```bash
cd /Users/sunny/WorkBuddy/2026-12-02-01-45-04/questly
./start.sh                        # 源码有变化才重建，之后秒起
ROOIEE_FORCE_BUILD=1 ./start.sh   # 强制重建
```

脚本行为：补齐依赖 → `alembic upgrade head` → 幂等灌演示数据 → **复用**已在 :8000 运行的 FastAPI → 仅当 `app/ components/ lib/ next.config.mjs` 比 `.next/BUILD_ID` 新时执行 `npm run build` → `next start -p 3000`。日志在 `.local-preview/{build,backend,frontend}.log`，Ctrl-C 同时停掉本脚本启动的进程。

| 入口 | 地址 |
|------|------|
| 网站 | http://localhost:3000 |
| API 文档 | http://localhost:8000/docs |
| 健康检查 | http://localhost:8000/health |
| 依赖健康 | http://localhost:3000/api/v1/health/dependencies |

**演示账号**：`demo@rooiee.com` / `Rooiee2026!!`（积分流水、盲盒）、`admin@rooiee.com` / `Rooiee2026!!`（运营后台）。本地 `ROOIEE_LOCAL_AUTO_VERIFY=1` 仅用于本机自动邮箱验证，**不进生产、不进测试**。

手动开发模式仍可用（`cd frontend && npm run dev`），但**不要与 `npm run build` 同时运行**（两者共用 `.next`）。

---

## 四、内容地图（19 条路由，含 404）

| 分组 | 路由 | 说明 |
|------|------|------|
| 品牌 | `/` | 8 章节滚动叙事、3D 几何、动效、真实任务卡 |
| 品牌 | `/about` | 品牌信念 / 四步玩法 / 任务弧线 / 四条信任原则 |
| 品牌 | `/faq` | 4 组 12 问，原生 `<details>` 折叠 + FAQPage 结构化数据 |
| 核心 | `/tasks` | 广场：分类快筛 + 位置/积分/截止筛选 + 排序 + 分页 + 四态 |
| 核心 | `/tasks/[id]` | 详情：完整 brief、分步指引、装备、拍摄示例、安全规则、相关推荐 |
| 核心 | `/tasks/[id]/submit` · `/submissions/[id]` | 执行提交（拍照/GPS/设备信号）与结果查询 |
| 积分 | `/blindbox` · `/profile` | Mystery Drops、积分账本流水 |
| 账号 | `/login` · `/publish` | 登录注册（真实 JWT）、发布任务 |
| 后台 | `/admin` 及 tasks/users/points/rewards/exports/observability | 7 页运营后台 |
| 兜底 | `loading` / `error` / `not-found` | 全局三态 |

---

## 五、内容层 `lib/content.ts`

**唯一文案源**，纯数据、零运行时依赖，server / client 组件都可安全引用。改文案改这里，不要散落在页面里。

- `QUEST_CONTENT`：12 条任务，每条含分类、难度、时长、tagline、2 段 brief、3 步指引、装备、拍摄建议、示例文案、奖励说明、品牌色。
- `getQuestContent(taskId, fallbackIndex)`：真实 API 的动态 id 按索引稳定映射到内容皮肤；`getRelatedContent()` 供详情页推荐。
- `HOW_IT_WORKS` / `ABOUT_INTRO` / `ABOUT_TIMELINE` / `TRUST_PILLARS` / `FAQ_GROUPS`：品牌叙事与帮助内容。
- `REWARD_TIERS`（**70% / 25% / 5%**）：与 `GET /blindbox/catalog` 契约一致；首页概率标签由它渲染，替代旧的硬编码 65/25/8/2，消除文案漂移。

> MOCK_TASKS（12 条）保留为**首屏内容与 API 不可用时的降级值**，同时承担 emoji / 渐变 / 距离展示皮肤。`toDisplayTask()` 把真实任务覆盖到皮肤上，视觉层零改动。

---

## 六、性能收口

- **生产构建**：`next start` 压缩输出、无客户端 source map、去掉 `X-Powered-By`；`/_next/static/*` 带 `Cache-Control: public, max-age=31536000, immutable`。
- **静态内容页**：`/about`、`/faq` 为 `force-static`，页面自身 JS 各仅 **167 B**；首页与广场也是预渲染静态 HTML，首屏无数据请求白屏。
- **首屏有内容**：广场与详情在真实 API 返回前直接输出内容层，不再先闪骨架或「任务不存在」。
- **动效运行时**（`components/playground/Motion.tsx`）：
  - 一个共享 `matchMedia` 订阅替代十几个组件各自监听；
  - 一个共享 `IntersectionObserver` 服务所有 `Reveal`；
  - `ScrollProgress` / `CursorGlow` 在 `requestAnimationFrame` 里直写 DOM，滚动**不再触发 React 重渲染**；
  - 全部效果遵守 `prefers-reduced-motion`。
- **无新增依赖**：没有引入动画库、状态库、UI 库或字体下载。

---

## 七、零外部接入清单（当前状态）

| 项 | 状态 |
|----|------|
| AWS S3 / Google Vision / SendGrid / FCM / Google Maps / PostHog | 全部 stub，由 `feature_flags` 控制，本地通知写 `notification_outbox` 且 `status=degraded` |
| 通知 outbox worker / 埋点上报后端 | 不接；埋点仅写本地库，通知失败永不阻塞主链路 |
| 生产 PostgreSQL + PostGIS | 不接，本机 SQLite + Alembic 0001–0004 |
| 美国主体 / 第三方账号 | 不接，条件性延后 |
| 唯一出站请求 | Google Fonts 样式表（可选增强，离线自动降级为系统字体） |

Cookie consent 仍是合规硬闸门：`hasConsent()` 为 false 时浏览器不发任何 utm / events 请求，服务端也会丢弃 `consent_given=false` 的报告。

---

## 八、验证结果（本机实跑）

| 验证项 | 命令 | 结果 |
|--------|------|------|
| 后端全量测试 | `.venv/bin/python -m pytest -q` | ✅ **110 passed** |
| 数据库迁移 + 幂等 seed | `alembic upgrade head` + `seed_demo.py` | ✅ 13 表；重复运行 0 新增；账本差异 **0** |
| 前端类型检查 | `tsc --noEmit` | ✅ 0 error |
| 前端生产构建 | `npm run build` | ✅ 19 路由、18 静态页、0 error |
| 一键启动（生产模式） | `./start.sh` | ✅ 复用 :8000、跳过无变化构建、`next start` 起 :3000 |
| 逐页 HTTP | 20 个路径 | ✅ 19 × 200 + 未知路径 404 |
| API 代理 | `/api/v1/tasks`、`/api/v1/health/dependencies` | ✅ 200 |
| 静态资源缓存头 | `/_next/static/*` | ✅ immutable |

---

## 九、遗留与下一步（均非本轮范围）

- 技术债：幂等 dict → Redis、JWT HS256 → RS256、导出进程内、EXIF/Vision 真实解析、真实任务卡摄影位。
- P0 账号（AWS / SendGrid / Google Maps）就绪后才需要填配置；不填不影响任何页面。
- 可选增强：真实生活摄影替换首页 photography slot、移动端首页细化、真实地图（当前刻意不接）。

> **复访钩子**：回来时告诉我先做视觉资产（真实摄影 / 3D 插画 / logo 三概念），还是清理技术债准备提测。
