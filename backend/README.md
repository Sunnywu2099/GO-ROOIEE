# ROOIEE backend — W3 Sprint1 代码骨架

真实可运行的 FastAPI 骨架：identity（注册/登录/me/GDPR 占位）+ task（发布/广场/详情/接受）。
契约来源：`/workspace/工程启动包/01-API契约与数据模型.md`（路径前缀 `/api/v1`、统一响应、错误码）。

## 环境与启动

```bash
cd /workspace/questly/backend
cp .env.example .env                 # 本地默认 SQLite，可直接跳过
../.venv/bin/python -m pytest        # 全量测试（SQLite 内存库，无需外部服务）
../.venv/bin/python -c "from app.main import app; print(app.title)"
../.venv/bin/uvicorn app.main:app --reload --port 8000
# Swagger: http://127.0.0.1:8000/docs   Health: http://127.0.0.1:8000/health
../.venv/bin/alembic upgrade head    # 迁移建表（写入 .env 的 DATABASE_URL）
```

依赖已按 `requirements.txt` 锁定版本安装在 `/workspace/questly/.venv`（实测 venv 初始只有 pip/setuptools，已补齐）。

## 已落地契约要点

- 统一响应 `{code,message,request_id,data}`；错误码按 01 §6（10004 缺幂等键、20005 错密码、20006 重复邮箱、30001 不存在/越权不可见、30002 超卖、30003 非法状态流转）。
- 所有 `/api/v1` 写接口强制 `Idempotency-Key`（UUID）；内存 dict 缓存首次响应 24h + processing 60s 占位，fingerprint=sha256(method+path+body)，租户按 token 隔离 —— **生产切 Redis，业务表唯一约束兜底**。
- 密码 bcrypt（rounds 由 `BCRYPT_ROUNDS` 配置，默认 12）；JWT HS256 含 sub/role/exp/iat/jti/ver；`get_current_user` 解析 Bearer 并校验 anonymized/suspended。
- 数据模型：时间戳三件套 + 软删除 `deleted_at` + 乐观锁 `version` + 显式状态枚举；SQLite 用 INTEGER PK 变体，生产 BIGSERIAL。
- 接受任务用 `UPDATE ... WHERE version=:v AND status='open' AND accept_count<max_acceptants` CAS 防超卖；越权体现在未公开任务（pending_review/draft/rejected）仅 creator/admin 可见，他人与游客 404/30001。
- 距离计算为纯 Python haversine 占位（500m 阈值），**TODO 切 PostGIS `ST_DWithin` + GIST**。

## 与上游的冲突点（已上报团长，未私改上游）

1. 派单描述写「Task 状态枚举 pending_review→open→accepted→submitted→approved/rejected」；01 §3.1/§3.3 中 `accepted/submitted/approved/rejected` 属 **submission_status**，task_status 是 7 态（draft/pending_review/open/in_progress/completed/rejected/cancelled）。本骨架严格按 01 实现，接受任务把 task 置为 `open→in_progress`。
2. 契约要求 access token 为 RS256（私钥存 Secrets Manager），派单基线要求 HS256 + PyJWT。骨架按派单用 HS256，生产切换点已在 `config.py`/`security.py` 标注。
3. 契约要求写接口全覆盖幂等缓存，骨架用内存 dict（派单允许），多进程下不共享，生产必须切 Redis。

## 生产 TODO（非 Sprint1 范围）

verify-email 实际发信 + 60s 冷却、refresh token Redis 轮换、admin 上架审核接口（`pending_review→open`）、
submission/verification/ledger/blindbox/admin 模块、Alembic 生产枚举 expand-contract、PostGIS 空间索引。
