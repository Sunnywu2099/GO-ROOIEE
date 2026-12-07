# ROOIEE 部署指南 · Vercel + 独立后端 + rooiee.com

本仓库是前后端分离结构：

- `frontend/` — Next.js 15 前端，部署到 **Vercel**
- `backend/` — FastAPI + SQLite 后端，部署到 **Railway**（推荐）或 Render

前端通过 `next.config.mjs` 的 rewrite 把 `/api/v1/*` 转发到后端。**该地址在构建时读取环境变量**，所以必须按下面顺序操作：先后端、再前端。

---

## 第 0 步：代码准备（已完成，需你确认推送）

本次改动已在工作区：

- `frontend/app/icon.svg` — favicon，棱晶盲盒 Logo（ink 版）
- `frontend/vercel.json` — Vercel 配置（东京区域 hnd1）
- `frontend/public/images/*` — 编辑式摄影 + 3D 棱晶资产
- `frontend/app/about/page.tsx` — About 页 3D 棱晶落地
- `backend/start_prod.sh` — 生产启动脚本（迁移 + seed + uvicorn）
- `backend/railway.json` / `backend/Procfile` — Railway 部署配置
- 本文件 `DEPLOYMENT.md`

> 推送命令：`git add -A && git commit -m "chore: deploy config + brand assets" && git push origin main`  
> 请确认后再执行——推送属于外部写操作。

---

## 第 1 步：部署后端到 Railway

1. 打开 <https://railway.app> → New Project → **Deploy from GitHub repo** → 选择 `GO-ROOIEE`
2. 创建后，进入服务设置：
   - **Root Directory** 设为 `backend`
   - Railway 会自动识别 `railway.json`，用 `bash start_prod.sh` 启动
3. 在服务的 **Variables** 标签添加环境变量：
   | 变量             | 值                                                 | 说明                                 |
   | -------------- | ------------------------------------------------- | ---------------------------------- |
   | `ENVIRONMENT`  | `production`                                      | 环境标识                               |
   | `JWT_SECRET`   | 一个随机 32+ 字节字符串                                    | 用 `openssl rand -hex 32` 生成，**必改** |
   | `CORS_ORIGINS` | `["https://rooiee.com","https://www.rooiee.com"]` | 允许前端域名跨域                           |
   | `DATABASE_URL` | `sqlite:////data/questly.db`                      | 见下方持久化说明                           |
4. **数据库持久化（重要）**：Railway 默认文件系统重启即丢。两种方案：
   - **推荐**：在 Railway 服务里 Add Volume，挂载到 `/data`，然后 `DATABASE_URL=sqlite:////data/questly.db`（注意是 4 个斜杠，绝对路径）
   - **省事**：不挂载卷，用默认 SQLite。重启后数据回到 seed 状态，仅适合演示
5. 部署完成后，打开 `https://<你的railway域名>/health`，返回 `{"status":"ok"}` 即成功。
6. 记下这个公网地址（形如 `https://questly-backend.up.railway.app`），下一步要用。

> 备选 Render：用 `render.yaml`（Blueprint）也可部署，但免费层**无持久化磁盘**，SQLite 数据每次重启都会重置。生产请务必用付费磁盘或改 PostgreSQL。

---

## 第 2 步：部署前端到 Vercel

1. 打开 <https://vercel.com/new> → Import Git Repository → 选择 `GO-ROOIEE`
2. 关键配置：
   - **Framework Preset**: Next.js（自动识别）
   - **Root Directory**: 点 Edit → 选 `frontend`
   - **Build Command**: `npm run build`（默认）
   - **Output Directory**: 留空（Next.js 默认 `.next`）
3. 展开 **Environment Variables**，添加一条：
   | 变量                         | 值                                                         |
   | -------------------------- | --------------------------------------------------------- |
   | `NEXT_PUBLIC_API_BASE_URL` | 第 1 步拿到的后端公网地址，如 `https://questly-backend.up.railway.app` |
   > 这条变量决定 `/api/v1/*` 转发到哪里。**构建时生效**，所以改了它要重新 Deploy（Redeploy 时勾选 "Use existing cache" 也会重新读环境变量）。

   > ⚠️ **值必须是纯地址：只填 `https://...`，不要带引号、反引号或前后空格。**
   > 常见踩坑：从聊天/文档复制时把引号一起粘进来（如 `"https://xxx.up.railway.app"`），
   > rewrite 的 destination 会以引号开头而非 `https://`，触发 `Error: Invalid rewrite found` 使构建退出 1。
   > 当前代码已用 `new URL()` 做规范化：会自动去掉包裹的引号/反引号/尾斜杠/空格，只保留协议+域名+端口；
   > 只有彻底非法的值（缺协议、含空格、localhost）才会跳过 rewrite，让构建通过（此时需后端的功能不可用）。
   > 所以想让功能完整，请填第 1 步生成的公网地址，以 `https://` 开头。若用 Railway 临时域名，
   > 注意它可能是 `https://xxx.up.railway.app` 而非文档示例中的 `questly-backend`，以实际生成值为准。
   >
   > 🔄 **改了环境变量或代码后必须 Redeploy，并确保用的是最新 commit `0abeab5`（或更新）。**
   > Vercel 不会自动用新代码重建仍停留在旧 commit 的 Deployment；在 Deployments 列表点最新一条 →
   > `...` → Redeploy，必要时取消勾选 "Use existing Build Cache" 强制重新构建。

4. 点 **Deploy**。等构建完成（约 1–2 分钟），得到一个 `*.vercel.app` 临时域名。
5. 验证：打开临时域名，检查首页、任务页、favicon 是否正常；随便点一个需要后端的功能（如盲盒），确认不报 500。

---

## 第 3 步：绑定 rooiee.com

1. 在 Vercel 项目 → **Settings → Domains** → 输入 `rooiee.com` → Add
2. Vercel 会给出 DNS 记录，通常：
   - **A 记录**：`rooiee.com` → `76.76.21.21`
   - **CNAME 记录**：`www` → `cname.vercel-dns.com`
3. 去你的域名注册商（GoDaddy / 阿里云 / Namecheap 等）的 DNS 管理页，把上面两条记录加进去。
4. 可选：同时添加 `www.rooiee.com`，Vercel 会自动 301 到主域名。
5. 等 DNS 生效（几分钟到几小时），Vercel 会自动签发 HTTPS 证书。

---

## 第 4 步：收尾核对

- [ ] `https://rooiee.com` 打开正常，favicon 是棱晶 Logo
- [x] 后端 `/health` 返回 ok
- [ ] 前端登录/任务/盲盒等需后端的功能可用（验证 `NEXT_PUBLIC_API_BASE_URL` 生效）
- [ ] CORS 无报错（浏览器控制台 Network 面板确认）
- [ ] 移动端布局正常

---

## 已知限制与后续建议

1. **SQLite 持久化**：Railway 需挂 Volume；Render 免费层会丢数据。大规模用建议迁移 PostgreSQL（`requirements.txt` 已预留 psycopg 注释）。
2. **JWT 密钥**：生产必须换成随机强密钥，`backend/.env` 里的 dev 密钥不能上生产。
3. **管理后台**：`/admin/*` 由 middleware 做 UX 门，真正安全边界是后端 `require_admin`，已在服务端强制。
4. **API rewrite 构建时固化**：改后端地址后必须重新 Deploy 前端。若希望运行时可改，可把 rewrite 改成 Vercel 的 `rewrites`（vercel.json）指向外部域名。
5. **区域**：Vercel 选了 hnd1（东京），对国内访问相对友好；但 rooiee.com 若主要面向国内且需合规，后续可考虑国内 CDN / 备案方案。
