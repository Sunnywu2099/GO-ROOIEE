# ROOIEE · 本地可运行代码骨架（W3–W5）

> 出品：全栈智造专家团｜更新：2026-12-02｜已完成 W3 身份/任务 · W4 防作弊 · **W5 积分账本 + 虚拟盲盒 + 运营后台**
> 后端 **92 测试全绿**、前端生产构建 0 error，均由团长独立实机复验。
> 本机部署：见「二、本地预览」；开发工具 Cursor，仓库 `Sunnywu2099/GO-ROOIEE`。

---

## 一、目录结构

```
questly/
├── start.sh                  # 一键启动（迁移 + 演示数据 + 前后端同起）
├── backend/                  # FastAPI：identity/task/submission/verification/ledger/blindbox/admin
│   ├── .venv/                # 本地 Python venv（已装依赖，不入库）
│   ├── .env                  # 本地配置（不入库）
│   ├── scripts/seed_demo.py  # 幂等演示数据
│   └── migrations/           # 0001 → 0003
├── frontend/                 # Next.js 15 App Router（含 app/admin/ 六页后台）
│   └── .env.local            # API 代理目标（不入库）
├── .vscode/                  # Cursor 解释器 / 调试 / 扩展推荐
├── .cursorrules              # 项目约定（Cursor 自动读取）
└── README.md
```

---

## 二、本地预览（推荐：一键启动）

```bash
cd /Users/sunny/WorkBuddy/2026-12-02-01-45-04/questly
chmod +x start.sh        # 首次
./start.sh               # Ctrl-C 同时停掉前后端
```

脚本自动：补齐缺失依赖 → `alembic upgrade head` → 灌演示数据 → 启动 FastAPI(:8000) 与 Next(:3000)。
日志在 `.local-preview/{backend,frontend}.log`。

| 入口 | 地址 |
|------|------|
| 网站 | http://localhost:3000 |
| API 文档 | http://localhost:8000/docs |
| 健康检查 | http://localhost:8000/health |

**演示账号**（登录页可一键登录，均已邮箱验证）：

| 角色 | 账号 | 密码 | 可看 |
|------|------|------|------|
| 普通用户 | `demo@rooiee.com` | `Rooiee2026!!` | 积分流水 `/profile`、盲盒开箱 `/blindbox` |
| 管理员 | `admin@rooiee.com` | `Rooiee2026!!` | 运营后台 `/admin/tasks` 等六页 |

演示数据：6 个任务、3 条积分流水、1 个盲盒订单、3 条审计日志；demo 余额 600 分，账本对账差异 = 0。

> 本地启动时设置 `ROOIEE_LOCAL_AUTO_VERIFY=1`：骨架未接 SendGrid，注册后自动完成邮箱验证以便直接登录。该开关**不进生产、不进测试**，生产仍走邮件验证链接。

### 手动分别启动（Cursor 调试用）

```bash
# 后端
cd backend
.venv/bin/alembic upgrade head
.venv/bin/python scripts/seed_demo.py
ROOIEE_LOCAL_AUTO_VERIFY=1 .venv/bin/uvicorn app.main:app --reload --port 8000
.venv/bin/python -m pytest -q        # 92 passed

# 前端（另开终端）
cd frontend
npm run dev                          # http://localhost:3000
npm run build                        # 0 error
npm run typecheck
```

前端统一请求本站 `/api/v1/*`，由 `next.config.mjs` 转发到 `http://localhost:8000`，无跨域问题。

---

## 三、已实现功能

| 模块 | 已实现 | 对应F编号 | Sprint |
|------|--------|-----------|--------|
| identity | 邮箱注册、bcrypt哈希、JWT登录、/me、邮箱验证占位、GDPR数据导出/删除 | F-01 | W3 |
| task | 发布(幂等键)、广场(筛选+分页)、详情、接受(乐观锁防超卖)、状态机 | F-02/03/04 | W3 |
| **submission** | 预签名上传(占位)、提交凭证、查询、retry、文字<10字硬拒、防重复/重提≤1次 | F-05 | **W4** |
| **verification** | **L1-L7 风险评分、风险分档、人工队列(RBAC+乐观锁认领)、审核通过/驳回重提** | **F-06** | **W4** |
| 基础设施 | 统一错误码+全局handler、Idempotency-Key中间件、Pydantic校验、Alembic两级迁移 | 跨模块 | W3/W4 |
| 前端 | 首页/广场四态/详情/发布/登录/个人中心/虚拟盲盒 + **执行提交页(拍照/SHA-256/GPS采集/device_signals) + 提交状态查询页** | F-01~F-06 | W3/W4 |
| **ledger** | **append-only 积分账本、幂等键/业务唯一约束/乐观锁三重防双花、冲正、对账差异=0** | **F-07** | **W5** |
| **blindbox** | **概率明示奖池、standard/premium 双档、月兑 2 次、冻结→抽奖→扣积分→订单单事务** | **F-08** | **W5** |
| **admin** | **任务/用户/积分/审核管理、人工调分、异步导出、审计日志、admin 垂直鉴权** | **F-12** | **W5** |
| 前端 W5 | 盲盒页/积分流水接真实 API、登录接真实 JWT、`app/admin/` 六页后台、一键演示账号 | F-07/08/12 | **W5** |

**尚未完成**（按排期属 W6+）：首页与任务广场仍渲染 `MOCK_TASKS`（W6 联调时切 `api.listTasks`）、真实 DB(PostGIS)、真实 S3/邮件、真实 EXIF/Vision 图片解析、社区、实物盲盒——均按冻结 V1.0 范围推后，非遗漏。

---

## 四、团长实机验证结果（非成员自报，团长独立复跑）

| 验证项 | 命令 | 结果 |
|--------|------|------|
| 后端全量测试 | `.venv/bin/python -m pytest` | ✅ **92 passed**（W4 基线 67 + W5 新增 25） |
| 后端导入 | `from app.main import app` | ✅ 7 个模块路由注册成功 |
| 数据库迁移 | `alembic upgrade head`（SQLite） | ✅ 9 张表（含 ledger_entries / blindbox_orders / audit_logs） |
| M2 闭环 | 提交 → 审核通过 → 发 120 分 → 开箱 -100 → 对账 | ✅ 余额 20，重复审核不双花，**差异=0** |
| 前端类型检查 | `npx tsc --noEmit` | ✅ 零错误 |
| 前端生产构建 | `npm run build` | ✅ 15 路由，0 error |
| 本地预览 | `./start.sh` + 真实 HTTP 登录/积分/开箱/后台 | ✅ 前后端同起，演示数据对账差异=0 |
| 依赖安全 | `npm audit` | ⚠️ critical=0，余 2 项见技术债 |

**L1-L7 测试覆盖（42 条 verification 用例）**：每层≥2条且含边界对拍——L2 499/500/501m、L3 199/200/201m、L6 1000/1001km/h、L7 汉明8/9、iOS降级、分档 25/30/70/75。

---

## 五、上游冲突裁决（成员上报，团长拍板）

### W3 裁决
| # | 冲突 | 裁决 | 理由 |
|---|------|------|------|
| 1 | Task 状态机 accepted/submitted vs 01 契约 | **按 01 契约**：7态，接受后 `open→in_progress` | 01 是冻结事实来源 |
| 2 | JWT RS256 vs 派单 HS256 | **骨架 HS256，生产切 RS256** | 骨架够用，生产多服务验签需非对称 |
| 3 | 幂等 Redis vs 派单 dict | **骨架 dict，生产切 Redis** | 单进程够用，多进程必切 |
| 4 | 路由 /publish /profile vs 02 IA /tasks/new /me | **V1.1 统一** | 走变更登记，避免返工 |

### W4 裁决（本轮新增，已改代码 + 全量回归通过）
| # | 冲突 | 裁决 | 理由 |
|---|------|------|------|
| R1 | iOS 降级原因 `ios_no_direct_signal`(派单) vs `ios_no_mock_signal`(01§7+TC-ANTI-003) | **改为 `ios_no_mock_signal`** | 冻结文档两处一致，派单口误；QA用例断言会失败，已改代码+测试 |
| R2 | manual 提交状态 `pending_review`(派单) vs `under_review`(01§3.1 DDL) | **统一 `under_review`** | `pending_review`是task发布态不可复用；已改流转+测试，保留旧枚举值向后兼容 |
| R3 | 旧图 L3+20(派单) vs TC-ANTI-013 L5+15 | **保留 L3+20** | 01§4.6 L3明确含"拍摄时间"、L5是"提交时间"；旧图属EXIF拍摄时间异常，归L3正确。用例库登记为偏差 |
| R4 | 提交间隔 <5s(派单) vs TC-ANTI-014 <1s | **保留 <5s** | 更严格防刷；权重皆5的倍数，成员用25/30/70/75阈值规避不可达29分档的处理正确 |

> R1/R2 已实质修改代码并回归 67 全绿；R3/R4 保留派单口径并在用例库登记偏差（不影响功能，进人工结论一致）。

---

## 六、技术债清单（上线前须清零/复核）

| # | 技术债 | 严重度 | 状态/关闭时点 |
|---|--------|--------|----------|
| TD-1 | Next.js 传递依赖 postcss 8.4.31 的 high（需升 Next 16.x 才清） | 中 | W9 安全门禁前评估；critical=0，静态CSS+SSG部署下风险面可控 |
| TD-2 | Next.js 15.x 的 moderate（response injection，需自托管转发不可信fetch才触发） | 低-中 | 同上，随 16.x 稳定版评估 |
| TD-3 | JWT HS256 → RS256 生产切换 | 中 | W7 提测前 |
| TD-4 | 幂等 dict → Redis 生产切换 | 中 | W7 提测前 |
| ~~TD-5~~ | ~~haversine 占位 → PostGIS ST_DWithin~~ | — | ✅ **W4 标注切换点完成**（代码保留 haversine，迁移注释含 PostGIS DDL，生产切换点已明确） |
| ~~TD-6~~ | ~~L1-L7 防作弊完整实现~~ | — | ✅ **W4 完成**（7层评分+42条边界用例；仅 EXIF/Vision 图片解析仍为占位，见下） |
| TD-7 | 前端路由统一到 02 IA（/tasks/new、/me） | 低 | V1.1 |
| TD-8 | EXIF 真实解析 + pHash 接 Google Vision（当前纯标准库占位） | 中 | W4 后续 / V1.1；已在 device_signals 留注入通道 |
| TD-9 | 评分同步执行 → 200QPS 下评估是否切 Celery 异步 | 中 | W6 联调压测时 |

---

## 七、品牌视觉与交互系统（2026-12-02 重构）

依据《ROOIEE — Brand Philosophy & Visual Design Brief》落地，方向：**PLAYFUL PREMIUM × COLORFUL DIGITAL PLAYGROUND × MODERN LIFESTYLE EDITORIAL**。

- **设计系统**：`app/globals.css` 的 `--rx-*` 变量（Brief §06 的 14 色）+ `tailwind.config.ts` 的 `rx` 色族；字体 Space Grotesk（标题/大字）+ Inter（正文），在 `layout.tsx` 以 `<link>` 引入并保留系统字体回退。原有 `--brand-*` / `quest-*` 令牌完整保留，功能页不受影响。
- **几何语言**：`components/playground/Geometry.tsx` —— 3D 立方体、球体、环、拱门、隧道、四角星、异形徽章、Hero 组合，全部 CSS/SVG，零图片零依赖。
- **动效组件**：`components/playground/Motion.tsx` —— 滚动显现、3D tilt、磁吸按钮、双向跑马灯、数字计数、滚动进度、鼠标光晕、彩带、动画进度条；统一支持 `prefers-reduced-motion`。
- **首页叙事**：Hero 主视觉（鼠标视差 + 点击彩带）→ 双跑马灯 → 品牌宣言 → 6 价值观 → DISCOVER→PLAY→EXPLORE→CONNECT→COLLECT sticky 滚动章节 → 倾斜任务卡 → Mystery Drops → 徽章墙 → 社区编辑卡 → 数字统计 → 终章 CTA。
- **全局框架**：Header logo 改品牌渐变「R」、首页透明化导航；Footer 改深色品牌页脚 + 六色渐变条。

> 社区卡片的渐变块是 `app/page.tsx` 中标注的 photography slot，取得授权的真实生活摄影后替换即可（Brief §09）。

## 八、下一步

W5 已完成并打通 M2 核心闭环，本机预览环境已部署（Cursor + GitHub）。下一步 **W6 归因埋点 + 通知 + 第三方降级 + 全功能联调**：

1. 首页与任务广场仍渲染 `MOCK_TASKS`，W6 联调时切 `api.listTasks`（技术债⑨）。
2. `auto_approve` 自动审批路径尚未纳入自动发奖（技术债⑧）。
3. 创始人侧 P0 账号（AWS / SendGrid / Google Maps）就绪后填真实配置。

> **复访钩子**：回来时告诉我先做 W6 的真实 API 联调演示，还是继续补齐视觉资产（真实摄影 / 3D 插画 / logo 三概念 / 移动端首页）。
