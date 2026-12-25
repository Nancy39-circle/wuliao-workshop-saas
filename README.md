# 物料工坊 SaaS（wuliao-workshop-saas）

面向活动主办方的活动物料生成器：粘贴嘉宾名单 → 选物料（胸牌 / 座位卡 / 嘉宾证）与主题 → A4 自动排版 → 服务端统一出图，导出可交付打印的 PDF / PNG。基于 [Wasp](https://wasp.sh)（Open SaaS 模板）多租户形态：团队 / 三角色（owner / editor / viewer）/ Free·Pro 配额。

- 演示账号：`demo@wuliao.local` / `Wuliao!Demo2026`（18 人示例名单草稿已备好）
- 产品与架构知识库：见 demo 仓库 `docs/`（业务方案 / 架构 / 决策链 D1–D23）

## 快速演示（纯 Docker，一条命令）

前置：Docker Compose、`openssl`，以及可访问 Docker Hub 的网络。仅供本机演示，入口绑定回环地址。

```bash
export DEMO_DB_PASSWORD="$(openssl rand -hex 24)"
export DEMO_JWT_SECRET="$(openssl rand -hex 32)"
export DEMO_SMTP_PASSWORD="$(openssl rand -hex 24)"
docker compose up --build
# 浏览器打开 http://localhost:8080，登录演示账号
```

栈结构：`db`（Postgres 16）→ `seed`（迁移 + 种子，一次性）→ `app`（Wasp server + 导出 Worker，含无头 Chromium）→ `web`（nginx 静态 client + API 反代，唯一入口 :8080）。

命令行快速过一遍核心故事（出实物 PDF，需 Node.js 22+，无需安装 npm 依赖）：

```bash
API_BASE=http://localhost:8080 node scripts/demo.mjs   # 产物落 demo-output/
```

演示模式不调用支付、OpenAI、S3 或网站分析服务，也不开放注册和邮件找回密码。Wasp 要求的邮件提供方指向仅 Docker 内网可达的 Mailpit，不使用外部邮件凭证。

8080 已占用时，可在独立项目中使用 `DEMO_PORT=8081 docker compose -p wuliao-verify up --build`，浏览器和脚本也改用 8081。

停栈：在保留这三个环境变量的终端执行 `docker compose down`。已有数据库卷重启时应沿用首次的密码；如确认要清除演示数据，再执行 `docker compose down -v`。

## 开发模式一键启动

前置（一次性）：[Node 24](https://nodejs.org)、[Wasp 0.26.2](https://wasp.sh/docs/quick-start)、Docker。

```bash
bash scripts/dev-up.sh
# 环境自检 → .env 就位 → dev DB 拉起 → 安装依赖和 Chromium → 迁移 → 种子 → git hooks → wasp start
```

结束后 `http://localhost:3000` 即用。旧式手动流程（备份参考）：`wasp start db` + `wasp db migrate-dev` + `wasp start`。

常用命令：

| 目的 | 命令 |
|---|---|
| 单元测试 | `npm test` |
| 视觉回归 + e2e | `env -u CI node --env-file-if-exists=.env.playwright.local node_modules/@playwright/test/cli.js test` |
| 全量流水线 | `bash scripts/ci.sh`（typecheck + 单测 + playwright + build；分段跳过见脚本头注释） |
| 演示脚本 | `node scripts/demo.mjs`（`API_BASE` 指向 :8080 可打 Compose 栈） |
| 种子重放 | `wasp db seed`（幂等） |
| 生产构建 | `wasp build` + `REACT_APP_API_URL=<入口> npx vite build` |

注意：
- **`wasp build` 会清空 `.wasp/out/`，不能与运行中的 `wasp start` 并存**（会杀死 dev server）——跑构建前先停 dev server；`scripts/ci.sh` 的构建段同理。
- `.env.server` / `.env.client` 缺失时从 `.env.server.example` / `.env.client.example` 复制（dev-up 自动做）。

## 流水线（提交即自动检查）

1. **本地闸门（当前无远端，这就是「提交即触发」的机制）**
   - `pre-commit`：单测（秒级），红灯阻断 commit（绕过：`git commit --no-verify`）
   - `pre-push`：全量 `scripts/ci.sh`，红灯阻断 push
   - 安装：`git config core.hooksPath .githooks`（dev-up 自动做；新 clone 手动一次）
2. **GitHub Actions（`.github/workflows/ci.yml`）**：接入远端后自动生效
   - `checks`：脚本语法检查、TypeScript 类型检查、单测及前后端生产构建。
   - `browser`：Ubuntu 跑团队与 bridge 功能回归；GitHub `macos-26` ARM64 运行器使用独立的 `github-macos-26-arm64` 视觉基线，避免与本机基线混用（D17）。两套基线使用相同的零容许差异像素比例；托管失败时归档实际图、基线图和差异图。
   - `production-image`：用全新 Compose 卷构建并启动生产镜像，验证 Studio 名单与三页 A4 PDF 下载。
   - 启用前配置仓库变量 `PLAYWRIGHT_LOGIN_EMAIL` 和仓库 Secret `PLAYWRIGHT_LOGIN_PASSWORD`，与 seed 的演示账号对应。来自 fork 的 PR 默认拿不到 Secret，浏览器检查不会静默跳过。
3. 托管仓库首次运行通过后，在 `main` 的规则中将 `checks`、两平台 `browser` 和 `production-image` 设为必需检查（名称以 Actions 实际显示为准）。用临时 PR 验证一个必需检查失败时无法合并，修复后再验证可合并。

## 目录速览

```
main.wasp.ts          Wasp 应用入口（路由 / auth / seeds / 各模块 spec）
src/studio/           物料工坊核心（原生工作台 / 渲染内核 / 草稿 / 服务端导出 / 本地导出 / 交付单）
src/teams/            M6 多租户（Team / Membership / 角色矩阵 / 配额 / 守卫）
src/auth/ + src/user/ 登录与账户（中文登录页）
src/payment/          支付（Stripe；演示模式禁用，Free/Pro 配额见 src/teams）
src/server/scripts/   种子数据（seedDemoData：演示账号 + 团队 + 示例草稿）
legacy/               Vite 的独立 HTML 入口（排版核心参考页，测试基线挂载）
tests/                playwright（visual 基线 + teams e2e）
scripts/              dev-up / ci / demo / m6-fill-quota
docker/ + compose     Docker 演示栈（server / web 两目标）
migrations/           Prisma 迁移（含 M6 多租户 backfill、模板示例表清理）
```

## License

[MIT](LICENSE)
