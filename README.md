# 物料工坊 SaaS（wuliao-workshop-saas）

面向活动主办方的活动物料生成器：粘贴嘉宾名单 → 选物料（胸牌 / 座位卡 / 嘉宾证）与主题 → A4 自动排版 → 服务端统一出图，导出可交付打印的 PDF / PNG。基于 [Wasp](https://wasp.sh)（Open SaaS 模板）多租户形态：团队 / 三角色（owner / editor / viewer）/ Free·Pro 配额。

- 演示账号：`demo@wuliao.local` / `Wuliao!Demo2026`（18 人示例名单草稿已备好）
- 产品与架构知识库：见 demo 仓库 `docs/`（业务方案 / 架构 / 决策链 D1–D23）

## 快速演示（纯 Docker，一条命令）

前置：仅 Docker。

```bash
docker compose up --build     # 首次约 5–10 分钟（镜像内 wasp build + vite build + Chromium）
# 浏览器打开 http://localhost:8080，登录演示账号
```

栈结构：`db`（Postgres 16）→ `seed`（迁移 + 种子，一次性）→ `app`（Wasp server + 导出 Worker，含无头 Chromium）→ `web`（nginx 静态 client + API 反代，唯一入口 :8080）。

命令行快速过一遍核心故事（出实物 PDF）：

```bash
API_BASE=http://localhost:8080 node scripts/demo.mjs   # 数十秒，产物落 demo-output/
```

停栈与清数据：`docker compose down` / `docker compose down -v`。

## 开发模式一键启动

前置（一次性）：[Node 24](https://nodejs.org)、[Wasp 0.26.2](https://wasp.sh/docs/quick-start)、Docker。

```bash
bash scripts/dev-up.sh
# 环境自检 → .env 就位 → dev DB 拉起 → 迁移 → 种子 → git hooks → wasp start
```

结束后 `http://localhost:3000` 即用。旧式手动流程（备份参考）：`wasp start db` + `wasp db migrate-dev` + `wasp start`。

常用命令：

| 目的 | 命令 |
|---|---|
| 单元测试（21 例，秒级） | `npm test` |
| 视觉回归 + e2e（13 例） | `npx playwright test`（复用运行中的 dev server；本机全局 `CI=true` 时用 `env -u CI`） |
| 全量流水线 | `bash scripts/ci.sh`（typecheck + 单测 + playwright + build；分段跳过见脚本头注释） |
| 演示脚本 | `node scripts/demo.mjs`（`API_BASE` 指向 :8080 可打 Compose 栈） |
| 种子重放 | `wasp db seed`（幂等） |
| 生产构建 | `wasp build` + `REACT_APP_API_URL=<入口> REACT_APP_PADDLE_CLIENT_TOKEN=test_placeholder REACT_APP_PADDLE_SANDBOX_MODE=true npx vite build` |

注意：
- **`wasp build` 会清空 `.wasp/out/`，不能与运行中的 `wasp start` 并存**（会杀死 dev server）——跑构建前先停 dev server；`scripts/ci.sh` 的构建段同理。
- `.env.server` / `.env.client` 缺失时从 `.env.server.example` / `.env.client.example` 复制（dev-up 自动做）。

## 流水线（提交即自动检查）

1. **本地闸门（当前无远端，这就是「提交即触发」的机制）**
   - `pre-commit`：单测（秒级），红灯阻断 commit（绕过：`git commit --no-verify`）
   - `pre-push`：全量 `scripts/ci.sh`，红灯阻断 push
   - 安装：`git config core.hooksPath .githooks`（dev-up 自动做；新 clone 手动一次）
2. **GitHub Actions（`.github/workflows/ci.yml`）**：接入远端后自动生效
   - `checks`（ubuntu，push/PR）：类型检查 + 单测 + 生产构建
   - `e2e`（ubuntu，push/PR）：团队 e2e + bridge（功能断言，不含视觉基线）
   - `visual`（macos，手动触发）：全量视觉回归——截图基线绑定 mac 系统字体（D17），Linux 上跑必红；私有仓库 macos 分钟数 10x 计费，故仅手动
3. 验证「红灯阻断」：故意改坏一个单测 → `git commit` 被 hook 拒绝（托管 CI 则是 Actions 红灯，分支保护开启时阻断合并）。

## 目录速览

```
main.wasp.ts          Wasp 应用入口（路由 / auth / seeds / 各模块 spec）
src/studio/           物料工坊核心（legacy iframe / 渲染内核 / 草稿 / 服务端导出 / 交付单）
src/teams/            M6 多租户（Team / Membership / 角色矩阵 / 配额 / 守卫）
src/server/scripts/   种子数据（seedDemoData：演示账号 + 团队 + 示例草稿）
public/legacy/        单文件零依赖的 legacy 工具（排版核心资产，iframe 挂载）
tests/                playwright（visual 基线 + teams e2e）
scripts/              dev-up / ci / demo / m6-fill-quota
docker/ + compose     Docker 演示栈（server / web 两目标）
migrations/           Prisma 迁移（含 M6 多租户 backfill）
```
