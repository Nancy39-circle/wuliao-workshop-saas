# 项目进度记录

> 每次 session 完成任务后，在顶部追加记录。不要删除历史。
> 格式：`## [日期] [任务名]`

---

## 2026-12-24 M7 验收通过并标记完成

- 项目负责人确认 M7 验收通过，`saas-m7` 标记为 `done`。验收依据：带操作标注的重录视频、同次下载的 3 页 A4 PDF，以及四项全绿的 GitHub Actions 运行 `51479793917`。未做实体打印，也未启用私有仓库托管合并阻断。

## M7 验收录屏按规则重录

- 新版录屏包含持续可见的光标、点击波纹、六步中文字幕，关键步骤留有阅读时间。已回放抽查，录屏 24.68 秒，同次下载的 PDF 为 3 页 A4；待用户复核。

## 2026-12-24 M7 浏览器验收录屏已交付

- 在隔离 Compose 演示环境 `http://localhost:8081` 使用 Chromium 录制登录、名单 18 → 1 → 18、服务端导出及历史下载。实测 PDF 为 3 页 A4、1,377,316 字节；抽查首页和末页中文、座位号、裁切线与页脚。录屏及 PDF 位于 `M7验收/`。未做实体打印，待产品复核。

## 2026-12-24 M7 托管 CI 全绿

- `46e8ba5` 经提交与推送钩子上 `main`，仅包含托管 macOS 专用基线及相关配置；未混入前端改动或依赖锁文件。保留本机视觉基线及截图差异阈值。
- GitHub Actions `51479793917` 四个作业全部通过：`checks`、Ubuntu 浏览器、macOS 26 浏览器、`production-image`。macOS 9 项截图比较与 1 项 bridge 通过，生产镜像专属用例由独立作业执行。M7 等待产品验收，不标记完成。

## 2026-12-24 M7 托管 Ubuntu 浏览器回归通过

- `41921ab` 通过提交与推送钩子后上 `main`，只含工作流与团队测试补丁，不含前端改动。Ubuntu CI 团队测试邮箱验证兜底连接本机临时 PostgreSQL，不再查找 Wasp 开发容器。
- GitHub Actions `51474760490`：Ubuntu 浏览器作业通过，3 条团队 E2E 及 1 条 bridge 通过，生产镜像专属用例在该作业按配置跳过；独立生产镜像与静态检查作业通过。macOS 视觉作业仍失败并归档 `macos-visual-diffs`（`17721009426`），基线未改，M7 未标记完成。

## 2026-12-24 SaaS 前端一体化：全量交互迁移与 Agent 自验

- 工作台导出全链路接通：主导出「导出 PDF / 导出 PNG」先确认最新草稿已保存（带 draftVersion 服务端校验，409 提示草稿已更新）再入队；保存失败不创建任务并提示重试。本地导出「本页 PNG / 全部 ZIP / 浏览器打印 PDF / 打印交付单」从 legacy 平移到原生（clientExports + specSheet，复用 renderer 与 D13 ZIP；修复 zip.ts 的 Buffer 依赖与 TS 泛型），viewer 全部禁用。
- 导出历史与团队页统一为 demo 视觉（wl-page 白卡片），复用 App 外层团队 context：顶栏切团队即时生效、不再整页刷新；历史页移除重复导出入口（主入口在工作台），保留下载/重试/配额与只读提示；登录页演示模式隐藏注册与找回入口。
- 测试迁移到原生选择器：e2e teams 3/3（权限、隔离 404/200、配额、非 owner 只读）；bridge 生产用例改走原生流程，legacy 参考页直开验证内核；9 张印刷稿基线改为直开 `/legacy/index.html`（钉回录制画布宽 672px + 中和末行合成残留），零像素差异、未重录。
- 自验：tsc 0 错、Vitest 28/28、dev Playwright 全量通过（XLSX/CSV/TXT 导入、空名单保留、保存失败重试、390px 无溢出、错误密码文案）；隔离生产栈（8082 全新卷）真实浏览器走登录→示例→立即导出→已完成 3 页→下载 3 页 A4 PDF→团队页，全程录屏为 `前端一体化-验收录屏.webm`，产物 `前端一体化-生产镜像验收.pdf`。
- 分支 `feat/frontend-unification` 保持未合入（等产品评审后按任务规则处理）；M7 栈与 main 未动。遗留：浏览器打印/交付单为调起打印路径，headless 无法自动断言打印对话框，需人工抽查一次。

### 评审结论（2026-12-24）

- 产品确认录屏验收通过：A01–A07 全部认可，`saas-frontend-unification` 标记 done；录屏可读性规范（光标标注、点击波纹、步骤字幕、放慢节奏）写入 `AGENTS.md` 工作规范第 6 条并同步项目记忆。

## 2026-12-24 M7 CI 补丁推送：Ubuntu 注册后验证仍阻塞

- 仅提交 4 个 CI 补丁文件，未混入前端改动。`c53360e` 通过提交及推送钩子后上 `main`：28 项单测、13 项本地 Playwright、前后端构建通过；生产镜像专属用例按本地配置跳过。
- GitHub Actions `51472017011`：静态检查、生产镜像及双平台数据库启动、迁移、播种均通过。Ubuntu 浏览器的 bridge 用例通过；团队首例注册后显示需验证，测试兜底报「未找到 wasp dev 数据库容器」，因为托管工作流启动的是原生 PostgreSQL。另两条团队用例未运行。
- macOS 视觉对比仍失败，但成功归档 `macos-visual-diffs`（artifact `17720528239`）。未改视觉基线或阈值；M7 保持进行中。

## 2026-12-24 M7 浏览器回归：隔离环境端到端通过

- 浏览器 CI 使用 Wasp Dummy 邮件提供方，不再复制凭证样例；生产 Compose 的 SMTP 不变。注册只在开发模式、显式启用 E2E 注册且邮件自动验证时开放。
- 使用 `main` 的干净副本及独立 PostgreSQL 18 验证迁移与播种、28 项单测、3 项真实 Chromium 团队 E2E 均通过，找回密码仍返回 503。团队下载直连测试仅允许指定环回端口且不跟随重定向。
- macOS 失败截图归档待托管复跑；未改基线或阈值。补丁未提交、未推送，现有前端改动不纳入本轮验证。M7 保持进行中。

## 2026-12-23 M7 浏览器回归跟进：补丁已写，待独立复验

- Ubuntu 浏览器 CI 保留演示模式，仅在开发环境、显式开启 E2E 注册且邮件自动验证时放行注册；生产演示与找回密码等入口限制不变。对中间件执行 8 项行为断言均通过。
- macOS 新增失败时保留 actual / expected / diff PNG，不上传 trace，未改基线或阈值。工作流 YAML、Bash 和差异检查通过；尚无新一轮截图证据。
- 全链路复验因临时测试配置里的凭证写入被环境策略拦截。补丁仅改工作流及演示中间件，未提交、未推送；当前工作区为 `feat/frontend-unification`，原有改动与运行服务均保留。M7 仍进行中。

## 2026-12-23 SaaS 前端一体化：中文登录和原生工作台首屏

- 独立分支 `feat/frontend-unification` 已完成中文登录、共享顶栏和直接渲染的 A4 工作台首屏，复用现有渲染内核，不改 M7 分支及印刷稿基线。
- 真实 Chromium 验证未登录拦截、中文校验与错误密码提示、正确登录、单顶栏、无嵌入工作台及 390 px 无横向溢出。类型检查及 28 项单测通过，已备四张首屏对照图。
- 按 PRD 等待首屏评审；导入文件、自动保存、实际导出、完整权限及出图回归尚未完成。未提交或推送。

## 2026-12-23 M7 托管 CI：两平台数据库通过，浏览器回归未全绿

- 经确认推送 `fb5ecfd`，未跳过钩子。YAML/Bash 校验通过；隔离 PostgreSQL 18 验证仅监听本机 TCP，端口占用时直接打印服务端日志。推送钩子的静态检查、Vitest 28/28、开发 Playwright 13/13、前后端构建通过。
- GitHub Actions `51362568290`：静态检查和生产构建通过；全新卷 Compose 的浏览器登录、加载名单、下载 3 页 A4 PDF 用例通过。Ubuntu 和 macOS 的 PostgreSQL 启动、迁移和播种均通过。
- 托管浏览器回归仍失败：Ubuntu 的双账号测试依赖注册，而演示模式中间件禁用注册（1 条通过、1 条失败、2 条未运行）；macOS 的 bridge 通过，9 张截图与本机像素基线不一致。未覆盖基线、未放宽阈值；M7 保持进行中。

## 2026-12-23 M7 首次推送 GitHub 私有仓库

- 经用户确认，将生产修复 `ac20d80` 及既有历史推送至 `Nancy39-circle/wuliao-workshop-saas` 的 `main`。提交和推送均未跳过钩子；本地环境配置和导出目录仍由 Git 忽略。
- 已配置 Actions 所用演示账号变量和 Secret，触发托管 CI（运行 `51355299478`）；结果待核对。
- GitHub 的规则集与经典分支保护接口均返回当前私有仓库需升级 GitHub Pro 或改为公开。用户选择保持私有、不启用托管合并阻断；保留本地推送钩子与 Actions。M7 保持待产品验收。

## 2026-12-23 M7 生产镜像修复：Studio 名单、三页 PDF 与超时熔断

- 将 SaaS iframe 移入 Vite HTML 构建入口，URL 和 HTML 内容不变；生产静态模块返回 `application/javascript`，真实 Chromium 名单 18 → 1 → 18 且无脚本错误。Chromium 将单标签 `web` 改写到 HTTPS 的问题以 Docker 内 DNS 别名 `export-render.test` 修复。
- 全新 Compose 卷实测 7 条迁移、自动播种退出 0、应用健康及演示脚本导出下载通过。PDF 为 3 页 A4、1.31 MB，抽查首页中文、裁切线与页脚。新增生产镜像 Playwright 用例和 GitHub Actions 检查；本机分开验证了 Chromium 名单交互和 API 下载，新增的浏览器登录到下载用例尚未完整执行。
- 最终镜像在隔离栈将超时设为 1ms：3 笔超时，第 4 笔熔断；实际检查无 Chromium 进程及临时文件残留。恢复默认后完整导出 3 页 PDF，目录仅留成功产物。28 项单测、类型检查、13 项开发浏览器回归及本地前后端构建均通过，未重录截图基线。
- 暂无 GitHub 远端且 CLI 未登录；托管运行与分支保护阻断未验证。M7 待产品验收，保持进行中。

## 2026-12-23 M7 本机演示跳过外部集成：迁移、播种与登录通过

- Docker 演示模式停用支付、OpenAI、S3、分析及邮件注册/找回入口；Wasp 邮件提供方指向无外网的 Mailpit。移除外部占位凭证；数据库、JWT 和 SMTP 密码由启动终端提供。关闭演示模式仍会拒绝缺失的集成配置。
- 镜像重建通过。隔离数据库成功应用 7 条迁移；修正种子命令缺少 `WASP_DB_SEED_NAME` 后自动播种退出 0，复跑不重复创建账号、团队或草稿。通过 `:8080` 实测登录和团队/草稿 API 返回 200，草稿为 18 人，十个禁用入口返回 503。类型检查和 25 项单测通过。
- 演示栈保留运行。浏览器人工登录与 Compose PDF 下载本轮未验收；M7 保持进行中。

## 2026-12-23 M7 Compose 启动验证：迁移通过，自动播种受配置阻塞

- 用已构建镜像和全新数据库卷启动隔离的 `wuliao-m7-pullcheck` 演示栈。PostgreSQL 健康，直接查询 `_prisma_migrations` 确认 7 条迁移成功且未回滚。
- `seed` 在 Wasp 环境变量校验时退出 1：共享配置缺少 Open SaaS 模板要求的支付、OpenAI、S3 和分析变量。数据库中用户、草稿均为 0，自动播种未完成。未写入或绕过缺失的凭证配置。
- `app`、`web` 因依赖 `seed` 成功退出而未启动，`:8080` 登录尚未验证；M7 保持进行中。

## 2026-12-23 M7 Docker 重建验证：补齐 `.wasproot` 后通过

- Dockerfile 将 `.wasproot` 复制到构建层的 `/app`。沿用本机代理执行 `docker compose build --pull`，退出码为 0；未再出现 `wasp install` 找不到项目根的错误。
- Wasp、Vite、服务端及种子包构建通过，`app`、`seed`、`web` 镜像均已生成。本次仅验证镜像构建，未启动服务；数据库迁移、自动播种、`:8080` 登录及 PDF 下载仍待验证。

## 2026-12-23 M7 Docker 镜像拉取复查：显式使用 macOS 代理后通过

- 宿主机直连 `registry-1.docker.io` 和 `auth.docker.io` 可解析 DNS，但 TCP 443 超时，未到 TLS 握手。显式走当前 macOS 代理后，Registry 返回预期的 HTTP 401 认证挑战，Token 端点返回 HTTP 200。
- `docker pull` 已成功获取 `nginx:alpine`、`node:24`、`node:24-slim` 和 `postgres:16-alpine`。不显式传入代理时，最小 BuildKit 构建和 Compose `build --pull` 均复现授权超时；在构建命令的进程环境传入 `HTTP_PROXY` / `HTTPS_PROXY` 后，两者均通过镜像元数据解析。不需要更换镜像源或修改全局配置。
- Compose 已进入 Dockerfile 应用构建阶段，随后在 `wasp install` 报找不到项目根。构建上下文有 `.wasproot`，当前 Dockerfile 未将它复制进构建层。该问题与镜像拉取分开；本次未修改 Dockerfile，完整启动和 `:8080` 演示仍待验收。

## 2026-12-23 M7 阶段验收：本地 CI 阻断与演示脚本通过

- **本地提交阻断：通过。** 故意改坏一个 Vitest 断言，`pre-commit` 退出码为 1，提交被拒绝，HEAD 未前进。恢复断言后，完整 `bash scripts/ci.sh` 退出码为 0：静态检查、Vitest 25/25、Playwright 13/13、前后端生产构建全部通过。此结论仅适用于本地，GitHub Actions 尚未实跑。
- **演示脚本（开发栈）：通过。** `node scripts/demo.mjs` 已走完登录、发起导出、等待完成和下载，实测 3.2 秒，生成 3 页、1.48 MB 的 PDF（`M7-演示导出.pdf`）。
- **Docker Compose：按用户决定暂缓。** 基础镜像拉取问题本轮不再排查；从零启动和 `:8080` 演示链路均未验收，M7 保持进行中。

## 2026-12-23 M7 收尾：本地阻断与演示已验证，Compose 待验收

- 故意破坏一个 Vitest 断言，pre-commit 退出 1，HEAD 未前进；恢复后 25/25。修正 Wasp 锁使用：全量 CI 前停止同项目开发服务，Playwright 不再删除锁文件。
- 完整 `bash scripts/ci.sh` 复跑退出 0：静态检查、Vitest 25/25、Playwright 13/13、前后端生产构建通过。修正了席位用例连续提交间未等待表单重置的问题，未改视觉基线。干净副本另验证了前后端及 seed bundle 构建。
- 修正 Compose 中的数据库配置、种子命令入口与 server bundle 构建；干净 clone 已通过 Compose 配置检查。Docker Hub registry 和认证端点直连超时，完整构建与 8080 下载未验证。
- 不安装项目依赖即可运行演示脚本。开发栈实测 3.2 秒，生成 3 页、1.48 MB PDF。已记录评审步骤及 D24/D25。
- GitHub Actions 已配置，仓库无远端，托管检查未运行；Worker 仅有单任务超时，连续超时熔断未实现。M7 保持未完成，等待完整验证与用户评审。

## 2026-12-23 M5+M6 正式验收通过（SaaS 化 0–6 里程碑闭环）

- **结论**：用户人工确认「验证通过」（PDF 目视 + 嘉宾证二维码手机扫描占位 URL 读出正确），加上此前全量自验收（浏览器/API/数据三层），M5+M6 闭环。tasks.json 的 saas-m5 / saas-m6 已标 done
- **评审周期沉淀**（三轮真实缺陷 + 一个产品决策）：D21 邮箱大小写全链路统一小写（两轮 backfill：User → Team.name）；D22 下载 CORS 预检（自定义 api 路由须声明 ALL，e2e 补真实浏览器下载断言）；D23 viewer 禁用 legacy 客户端导出（产品选 A）。测试体系结构性盲区已修：Node 层请求不经浏览器 CORS，关键链路须真实 UI 事件验证
- **下一步 M7（流水线固化与一键启动）**：目标 = 提交即触发自动检查、新机器一条命令可起、演示脚本短时间跑完；范围含 CI（lint/单测/视觉回归/构建）、Docker Compose、种子数据、演示脚本、可选 Harness Open Source 体验；验收 = 故意制造失败验证流水线阻断、按说明从零启动、走完演示脚本。**M7 待办已知项**：vitest 裸跑误收集 playwright spec（当前正确命令 `npx vitest run src`）、导出 Worker 超时策略（M5 遗留）
- **环境注意（备查）**：本机全局 `CI=true` 需 `env -u CI` 跑 playwright；wasp/db 命令需沙箱外执行；测试凭证 `.env.playwright.local`；dev DB 容器 `wasp-dev-db-OpenSaaS-286f49323b`

## 2026-12-23 M6 评审决策落地：viewer 禁用 legacy 客户端导出（D23，产品选 A）

- **背景**：全量自验收发现 iframe 内 legacy 客户端导出按钮对 viewer 未禁用，可绕过服务端月导出配额；产品决策选 A（viewer 禁用）
- **实施**：`public/legacy/index.html` 新增 `studio-set-export-allowed` 消息处理 + `setExportAllowed()`（禁用 printBtn/pngBtn/allBtn/specPdf/specDownload，title「只读成员不能导出」、保存/恢复原 title；新增 `.btn:disabled` 样式）；`StudioPage.tsx` 在 legacy-ready 与 isViewer 变化时下发权限 postMessage
- **验证**：teams e2e 新增双向断言（viewer 3 个按钮禁用 + owner printBtn 可用）走真实浏览器 iframe，3/3 全绿；全量 playwright 13/13；vitest 21/21
- **边界**：Free 档 owner 客户端导出保留（demo 期行为）；交付单预览入口可看、其内下载按钮禁用；SaaS 副本专属补丁（demo 同步 legacy 需重放，文件内有注释标记）

## 2026-12-23 M5+M6 全量自验收（用户要求「自己全部验证一遍」）

- **背景**：用户连续三轮评审发现真实缺陷（邮箱大小写 ×2、下载 CORS 预检），要求 Agent 先自验全量再交人工。本轮把 sprint_output.md 的 M6+M5 验收步骤全部自查一遍（浏览器级 + API 级 + 数据级），并修复一个测试体系结构性盲区
- **浏览器级（browser agent，全 PASS）**：
  - m6-quota 超额演示：配额行「本月导出 10/10（Free 档） · 升级 Pro」+ 10 行历史 + 红色报错「本月导出额度已用完（10/10，Free 档）。升级 Pro 可获得每月 300 次导出。」
  - A 侧（verifyui）：载入示例名单 → 草稿自动保存与恢复提示 → 服务端导出 PDF →「已完成 · 3 页」；/team 加第 3 人后「席位 3/3 · 草稿 1/5 · 本月导出 1/10 · 升级 Pro」；第 4 人（m5-export）被红色拒绝「席位已达上限（3/3，Free 档）。升级 Pro 可扩展至 10 个。」
  - B 侧（verifyb，viewer）：切团队后 /studio 只读横幅「你是该团队的只读成员：可查看草稿、导出历史并下载产物，但修改不会保存，也无法发起导出。」+ 两处导出按钮 disabled + title「只读成员不能导出」；iframe 内改动名单（加 X）→ 刷新后未保存（356 字符原样恢复）；/studio/exports 下载 A 团队产物无任何「下载失败」告警、行状态「已完成 · 3 页」；/team 无添加表单/角色 Select/移除按钮，有「退出该团队」
- **API/数据级（全 PASS）**：PNG 多页 → ZIP（3 文件 store 法 9.67MB）；PDF /Type /Page 计数 3 + MediaBox 594.96×841.92（A4）；无草稿导出 400「请先在物料工坊中输入名单并保存草稿」；失败重试闭环（DB 注入 failed → retry 200 → done/attempts=2/错误清空）；useCurrentTeam 对 localStorage 残留非成员 teamId 有回退（find ?? first + 自动覆写）
- **测试体系修复（结构性）**：teams e2e 原用 `page.request.get`（Node 层，不经浏览器 CORS 预检）——正是 D22 漏测的技术根因。已补「真实点击下载按钮 → waitForEvent('download')」断言（viewer 视角走完整 CORS+blob 链路），e2e 3/3 复跑全绿
- **新发现（产品决策待定，未修）**：iframe 内 legacy 客户端导出按钮（导出打印 PDF / 下载本页 PNG / 全部导出等）对 viewer 未禁用——viewer 与 Free 用户可绕过服务端导出配额（数据可见性本身合规，但 Pro 月导出 10/300 的商业模式可被绕过）。需产品决策：viewer 禁用 legacy 导出 vs 接受 demo 期行为
- **验证汇总**：vitest 21/21；teams e2e 3/3（含新断言）；全量 playwright 13/13；无 token 401 / 非成员 404 / POST 405 语义保持

## 2026-12-23 M6 评审修复三：下载 CORS 预检失败（D22）

- **现象**：用户评审 M5/M6 验收步骤 4 点「下载」报「下载失败：Request failed due to a network error: GET …/api/exports/:id/download」；产物文件与任务行均在（DB 行 UTC 06:05:40 = 本地 14:05:40，任务 done）
- **根因**：Wasp 把自定义 api 路由生成为 `router.get(path, [auth, ...全局中间件])`，中间件**绑死在声明方法上**；浏览器带 Bearer 的跨域请求先发 OPTIONS 预检 → 不匹配 GET → Express 默认 OPTIONS 应答（无 Access-Control-* 头）→ 预检失败 → fetch TypeError →「network error」。GET 响应本身带 ACAO（cors 在链里、auth 是可选解析），仅预检断链。/auth 与 /operations 用 router.use 全方法挂载所以正常；e2e 走 Node 直连无 CORS 概念，此前全绿属漏测——**M6 的 Bearer blob 下载修复从未在真实浏览器验证过**，本轮补上
- **修复**：`src/studio/export/export.wasp.ts` 下载路由 `api("GET"→"ALL")`（生成 router.all，预检穿过 [auth, cors] 链由 cors 应答 204）；`download.ts` 对非 GET 返回 405 保持语义
- **验证**：OPTIONS 预检 204 + ACAO/ACAM/ACAH；m5-export 全链路（request-export → done → Bearer 下载 200 + 1.5MB PDF 魔数 + Content-Disposition + ACAO）；无 token 401、非成员 404、POST 405；浏览器实测（browser agent）点「下载」无任何「下载失败」告警、请求 200、行状态「已完成 · 3 页」；vitest 21/21；playwright 13/13 复跑全绿
- **排查插曲**：首查该 job 按 id 精确匹配返回 0 行、随后列表查询却在——首查笔误所致（行本身健在）；DB 时间戳为 UTC 存储，与文件 mtime 差 8 小时属正常
- **决策**：新增 D22；m5-export 团队导出历史新增一条本轮测试任务（「未来大会 2026」pdf 3 页），可直接用作 M5 验收的现成素材

## 2026-12-23 M6 评审修复：邮箱大小写全链路统一小写（D21，评审发现缺陷）

- **背景**：用户评审 M6 双账号验收时发现的两个「bug」实为同一根因：Wasp 身份层（AuthIdentity）强制小写，`User.email` 却按注册表单原样存（评审账号被自动填充带成混合大小写）→ ①addTeamMember 邀请先转小写再精确匹配，混合大小写账号永远「该邮箱尚未注册」；②用户以为注册的是小写、账号实际混合大小写，再注册小写变体又被身份层判为同一账号拒绝
- **修复**：`src/auth/userSignupFields.ts` getEmailUserFields 三个 getter 统一 normalizeEmail（email/username/isAdmin 同步覆盖，服务端规范化）；`src/teams/operations.ts` addTeamMember 查询改 `mode: 'insensitive'`；`migrations/20261223103000_normalize_user_emails/` backfill（email 全部 lower、username 与 email 镜像的行同步 lower），`wasp db migrate-dev` 已应用
- **验证**：混合大小写注册 `CaseInvite@Example.COM` → DB 存 `caseinvite@example.com`；Bearer 直连 `/operations/add-team-member`（body 需 superjson `{"json":{...}}` 包裹）邀请混合大小写邮箱 → 200 且 Membership 建立；vitest 21/21、playwright 13/13 复跑全绿；测试痕迹已清理（caseinvite 的 Membership 已删，账号保留）
- **评审辅助（同日接手时做）**：清空 m5-export@test.local 的 11 条历史导出（避免 M6 配额闸门挡住 M5 验收步骤）；确认 m6-quota 10/10 超额态完好；发现裸跑 `npx vitest run` 会误收集 playwright spec 文件报 3 个文件级失败（单测本体 21/21 过，正确命令 `npx vitest run src`，此前记录的「17 例」漏计 parse 4 例）——vitest 未配置排除 playwright spec，记入 M7 修复
- **决策**：新增 D21（见 docs/TECH_DECISIONS.md）；M5+M6 仍待用户继续完成人工验收
- **二轮修复（同日，用户复验发现）**：/studio 团队栏仍显示「NancyW@example.com 的团队」——默认团队名 Team.name 含邮箱、未随首轮 backfill（真实漏项）；补 migration `20261223110000_normalize_team_names`（wasp db migrate-dev 已应用，nancyw 两团队名已小写）。浏览器级实测（browser agent 三轮全 PASS）：①混合大小写注册 `VerifyUI@Example.COM` → /studio 团队栏「团队：verifyui@example.com 的团队 · 你的角色：所有者」；②/team 卡片标题与成员行邮箱均小写、角色徽章正常；③退出后逐键输入混合大小写邮箱登录成功，展示保持小写。**展示层语义定版：登录输入大小写随意，存储与所有展示一律小写规范形（D21，行业惯例）**

## 2026-12-23 SaaS 化 M6 完成：多租户/角色/配额（待评审）

- **结论**：已在 `~/Projects/wuliao-workshop-saas/app` 完成 M6：Team/Membership 数据模型 + migration（存量数据 backfill），三角色权限矩阵（owner/editor/viewer），草稿与导出全链路 teamId 隔离（含下载 API），Free/Pro 三维配额（席位 3/10、草稿 5/200、月导出 10/300，owner 用户级订阅状态映射团队档位），团队管理页 /team 与团队切换，e2e 双账号交叉越权验证 3/3 全绿
- **产品确认的三项决策**（已入 TECH_DECISIONS D19/D20）：①三角色模型（owner 管成员订阅 / editor 编辑导出 / viewer 只读）；②订阅保持模板用户级形态不迁移，团队档位看 owner 订阅状态（payment/webhook 零改动）；③Free/Pro 三维配额数字
- **数据模型**：Team（name/ownerId）+ Membership（userId+teamId 唯一，role 枚举字符串）；StudioDraft/ExportJob 新增必填 teamId（隔离键），userId 保留为「创建者/触发者」展示字段。migration 手写（先可空列 → backfill 每个存量用户建个人默认团队并归属 → SET NOT NULL + 外键索引），wasp shadow db 校验通过；4 个存量用户/11 条导出任务归属无孤儿。新用户由 `ensureDefaultTeam()` 懒建（listMyTeams 首次触发，幂等）
- **隔离语义**：非成员一律 404（不暴露存在性）；成员权限不足 403 带人话文案（「当前角色『只读成员』没有导出权限」）。requestExport 月配额断言 402 + 升级引导文案
- **修复 M5 遗留的下载鉴权 bug（重要）**：Wasp 0.26 自定义 api route 认证走 `Authorization: Bearer`（非 cookie），ExportsPage 原裸 `<a href="/api/exports/...">` 在浏览器中不带 token（dev 下还命中 vite SPA fallback 返回 index.html）——M5「下载按钮可用」实际从未真正拿到产物。M6 e2e 双账号验证暴露后修复：改用 `wasp/client/api` 的 ky 实例（自动带 Bearer）取 blob 触发下载，带错误提示
- **本轮落地文件**：`src/teams/`（roles / quota / guards / operations / teams.wasp / TeamPage / useCurrentTeam）、`src/studio/operations.ts` 与 `src/studio/export/operations.ts`（teamId 化）、`export/download.ts`（团队归属校验）、`StudioPage.tsx` / `ExportsPage.tsx`（团队上下文 + viewer 禁用 + 配额展示）、`migrations/20261223093000_add_team_membership/`、`tests/e2e/teams.spec.ts`（双账号越权 e2e）、`scripts/m6-fill-quota.sh`（配额超额评审辅助）
- **验证结果**：
  - 单测：vitest 17 例（teams 13 + layout 4）全绿（角色矩阵边界、订阅档位映射、配额断言边界、UTC 自然月）
  - e2e 双账号交叉验证 3/3：①viewer 在 /studio 与 /studio/exports 导出入口禁用 + 只读提示；②A 团队产物 viewer(B) 下载 200、非成员(C) 404（Bearer 直连 API server 实测）；③Free 席位 3/3 满后第 4 人被拒（「席位已达上限…升级 Pro」文案出现）；④非 owner 在 /team 无添加表单/移除按钮
  - 视觉回归：全量 npx playwright test（视觉 10 + e2e 3）全绿，排版零回归
  - wasp compile 类型检查通过
- **评审方法（请按此验收）**：
  1. dev server（`bash init.sh` 或 `wasp start`）后浏览器开 localhost:3000，注册任意新账号（或 m5-export@test.local / [本地测试密码已移除]）→ /studio 顶部出现「团队：xxx 的团队 · 你的角色：所有者」与「团队管理」入口
  2. /team 页：顶部「Free 档」徽章 + 席位 1/3 · 草稿 x/5 · 本月导出 x/10 与「升级 Pro」链接
  3. 双账号越权（核心验收）：再注册第二个账号 B；A 在 /team 把 B 邮箱加为「只读成员」→ B 登录 → /team 切到 A 团队 → 回 /studio：出现只读提示条、导出 PNG/PDF 按钮禁用（悬停提示「只读成员不能导出」）；B 进 /studio/exports 同样禁用；B 在 iframe 改名单不会被保存（刷新即回 A 的原草稿）
  4. B 可下载 A 团队导出产物（导出历史页「下载」），体验 Bearer 下载正常落盘
  5. 席位上限：A 继续添加第 3、4 人——第 4 人被拒并提示「席位已达上限（3/3，Free 档）…升级 Pro」
  6. 月导出配额（可选演示）：注册 m6-quota@test.local 进一次 /studio → `bash scripts/m6-fill-quota.sh m6-quota@test.local` → 刷新 /studio/exports 显示「本月导出 10/10（Free 档）」→ 点导出 → 红色超额提示带升级引导
  7. 回归：`cd ~/Projects/wuliao-workshop-saas/app && set -a && source .env.playwright.local && set +a && env -u CI npx playwright test` 应 13 passed（视觉 10 + 团队 e2e 3）；`REACT_APP_API_URL=http://localhost:3001 npx vitest run` 17 passed
- **遗留（均已记录）**：owner 所有权转让与退出限制（403 提示「当前版本暂不支持」）；草稿配额在单草稿模型下不会实际触顶（多草稿模型上线后自然生效，D20）；导出 Worker 超时策略（M5 遗留，M7 范围）；团队邀请走「已注册邮箱直接添加」（邮件邀请链接属后续增强）
- **环境注意**：本机 shell 有全局 `CI=true`，跑 playwright 会被误判 CI 触发 retry；用 `env -u CI npx playwright test` 规避（已写入本文件备查）



- **结论**：已在 `~/Projects/wuliao-workshop-saas/app` 完成 M5（提交 cde0957）：导出从「用户本机打印」升级为「系统统一出图」。Playwright 无头 Chromium 复用 `src/studio/renderer` 的 `renderSheetToCanvas`（零渲染逻辑改动），PDF 走 Chromium 打印引擎（`@page A4 margin 0`，与 legacy 打印路径同构），PNG 单页直出 / 多页打 store-only ZIP（D13 平移为 server 模块）。ExportJob 任务表含草稿快照（可复现），PgBoss Worker 消费（dev 实测运行），支持失败重试；产物落 `.data/exports/`（gitignore），下载走 `GET /api/exports/:id`（auth: true 校验归属）；新增导出历史页 `/studio/exports`（3 秒轮询、下载、重试）与 StudioPage 服务端导出入口（无草稿时错误提示）
- **顺手完成**：清理 legacy `legacy*` 9 个死函数 + 孤儿 `fitFont`（-342 行，纯删除，语法验证 + 视觉回归保护）
- **修复 M2 起的视觉测试注入 bug（重要）**：`loadDeterministicDraft` 里 `locator.evaluate(({type, theme}) => ..., {type, theme})` 回调第一参数实为 DOM 元素（body），解构出的 type/theme 一直是 undefined——**确定草稿从未真正注入**，9 场景实际渲染的都是壳层 hydrate 的同一状态。M2/M4 的「全绿」是 actual 与基线录到同一坏状态的自洽假象（M4 基线 9 张 MD5 完全相同=badge/midnight 一张图）。已修复回调签名 `(_body, {type, theme})`、加注入生效断言（mismatch 即 throw）、重录 9 张互异基线，连续三轮 10/10 全绿
- **产品确认的两项决策**（已入 TECH_DECISIONS D15–D18）：本轮不嵌字体（mac 逐像素一致，Linux 部署前再统一嵌字体并重录基线）；签到二维码保持 example.com 占位（renderer 不动，env 预留 CHECKIN_BASE_URL）
- **本轮落地文件**：`src/studio/export/`（exportRunner / exportJob / operations / download / zip / export.wasp）、`src/studio/ExportRenderPage.tsx`、`src/studio/ExportsPage.tsx`、`src/studio/themes.ts`、schema.prisma ExportJob + 两个 migration、`tests/visual/legacy-studio.spec.ts`（注入修复+断言）
- **验证结果**（全部通过）：
  - API 端到端：18 人 badge → PDF 3 页 1.5MB（%PDF 魔数）、PNG 3 页 ZIP 9.6MB（PK 头）、单页 PNG 2.2MB、无鉴权下载 401
  - 失败重试链路：DB 注入坏快照 → failed（zod 拒绝）→ 修复快照 → retry → done（attempts=2）
  - 视觉回归：注入修复后重录基线（9 张互异）→ 连续三轮 `10 passed`；死代码删除零回归
  - 浏览器 UI：登录 → /studio → 服务端导出 PDF/PNG → /studio/exports 出现「已完成 · 3 页」→ 下载按钮可用
- **评审方法（请按此验收）**：
  1. `bash init.sh` 后打开 `~/Projects/wuliao-workshop-saas/app`，dev server 已在跑（localhost:3000）
  2. 浏览器登录 `m5-export@test.local` / `[本地测试密码已移除]` → 进 /studio
  3. iframe 内点「载入示例名单」→ 顶部点「服务端导出 PDF」→ 跳转 /studio/exports，等状态变「已完成」
  4. 点「下载」得 PDF：核对与 mac 预览一致（3 页 A4、中文字体、裁切线、页脚）
  5. 再导出 PNG：多页时应得 ZIP（解压后逐页 PNG）
  6. 对照 `/tmp/m5-export-test/` 下的预生成产物（m5-export.pdf / m5-export.zip / m5-single-page.png）
  7. `cd ~/Projects/wuliao-workshop-saas/app && npx playwright test`（凭证在 `.env.playwright.local`）确认 10 passed
  8. 手机扫嘉宾证导出 PDF 上的二维码（切 pass 物料再导出）应读出 `https://wuliao.example.com/checkin?...` 占位链接
- **遗留（均已记录）**：D17 字体嵌入（Linux 部署前）、D18 真实签到域名接入、D16 S3 产物存储（部署阶段）、导出 Worker 生产超时策略（M6/M7 范围）

## 2026-12-21 SaaS 化 M2 完成：建立排版安全网（已评审通过）

- **结论**：已在 `~/Projects/wuliao-workshop-saas/app` 完成 M2：为 `/studio` 中 iframe 挂载的 `/legacy/index.html` 建立 Playwright 视觉回归护栏，生成 3 类物料 × 3 套主题共 9 张 golden 截图，并已接入 GitHub Actions
- **本轮落地文件**：
  - `package.json`：新增 `@playwright/test` 与 `test:visual` / `test:visual:update` 脚本
  - `playwright.config.ts`：固定 viewport、单 worker、截图断言配置、复用/拉起本地 Wasp server
  - `tests/visual/legacy-studio.spec.ts`：登录 `/studio`、进入 iframe、固定随机性/时间、对 canvas 执行截图比对
  - `.github/workflows/visual-regression.yml`：新增视觉回归 CI
- **关键调试结论**：
  - 登录页输入框不能依赖 `getByLabel()`，最终改为稳定的 input selector（`input[type="email"], input[name="email"]` 与 `input[type="password"]`）
  - `frameLocator()` 返回 `FrameLocator`，不能直接 `.evaluate()`；应对 iframe 内 locator（如 `body`）调用 `evaluate()`
  - `/studio` 页面需先等待标题出现，再断言 iframe；否则容易过早失败
- **验证结果**：
  - 单条 `badge / minimal` 先行自证通过
  - 全量 9 条 Playwright 用例通过：`9 passed`
  - 连续跑两次截图比对均通过，确认结果稳定
  - 用户已逐张核对 `tests/visual/__screenshots__/` 中 9 张图，确认“当前结果正确，可作为 M2 baseline”
- **评审步骤（已执行通过）**：
  1. 打开 `~/Projects/wuliao-workshop-saas/app/tests/visual/__screenshots__/`
  2. 逐张确认 9 张图：badge/seat/pass × minimal/midnight/sunset
  3. 连续两次运行 `npx playwright test tests/visual/legacy-studio.spec.ts`
  4. 结果均为 `9 passed`
- **边界确认**：本轮未改 demo 内部实现、未拆 legacy 文件、未触碰 M3 数据持久化，符合 M2 范围

## 2026-12-21 SaaS 化 M1 完成：/studio 壳子接入 demo（待评审）

- **结论**：已在 `~/Projects/wuliao-workshop-saas/app` 完成 M1 接入：新增受保护路由 `/studio`，登录成功默认跳转改到 `/studio`，新增 Studio 页面并以 iframe 挂载 `/legacy/index.html`，同时把「物料工坊」接入登录后顶部导航与用户菜单
- **Wasp 0.26 受保护页写法已核实**：查 `.wasp/spec` 类型定义后确认正确写法为 `page(Component, { authRequired: true })`，不是把 `authRequired` 写在 `route()` 第四参里；本次按该写法实现 `StudioRoute`
- **静态接入方式**：按边界要求保持 demo 只读，使用 `cp` 将 demo 根目录 `index.html` 复制到 `app/public/legacy/index.html`，SaaS 壳子仅通过 `/legacy/index.html` 引用，不改 demo 内部实现
- **页面与导航改动**：
  - `main.wasp.ts`：新增 `route("StudioRoute", "/studio", page(StudioPage, { authRequired: true }))`
  - `src/studio/StudioPage.tsx`：新增 Studio 壳页面，包含标题区、验收步骤提示、iframe 挂载区与「新标签打开工具」入口
  - `src/auth/auth.wasp.ts`：`onAuthSucceededRedirectTo` 从 `/demo-app` 改为 `/studio`
  - `src/auth/hooks/useRedirectIfLoggedIn.ts`：默认重定向改为 `/studio`
  - `src/client/components/NavBar/constants.ts` 与 `src/user/constants.ts`：把「物料工坊 / 物料工坊 Studio」接入登录后导航与用户菜单
- **环境插曲**：首次浏览器验收命中旧的后台 `wasp start` 进程，导致新路由未生效；随后按约定清理 `.projectlock` / 重新 `wasp install` / 重启应用。期间 `wasp clean` 会删除 `.wasp/` 与 `node_modules/`，需要再次 `wasp install` 才能恢复；`wasp build` 在 production 模式下会因 Dummy emailSender 报错，这不影响本地 `wasp start` 开发验收
- **浏览器验收现状**：
  - 已确认登录态下可进入 `/studio`，页面可见「物料工坊 Studio」标题，且检测到 `iframe src="/legacy/index.html"`
  - 未登录访问 `/studio` → `/login` 的链路，本轮被浏览器现存登录态阻断，自动化复验无法拿到纯净未登录证据；建议用户评审时使用无痕窗口或先手动登出后再验
- **建议评审步骤（请按此验收）**：
  1. 打开无痕窗口访问 `http://localhost:3000/studio`，预期：被重定向到 `/login`
  2. 使用 `test-m0@wuliao-test.local / [本地测试密码已移除]` 登录，预期：进入 `/studio`
  3. 在页面顶部看到「物料工坊 Studio」与「新标签打开工具」按钮，预期：页面中部展示 legacy 工具 iframe
  4. 粘贴一份名单，依次切换胸牌 / 座位卡 / 嘉宾证，再切换 3 套主题，预期：界面路径与 demo 保持一致
  5. 分别执行导出 PNG、打印 PDF、打开交付单，预期：三条路径都能正常打开/下载
- **遗留 / 风险**：当前仅完成「壳子装下工具」阶段，legacy demo 仍以整页 iframe 形式接入；未对 demo 内部逻辑、状态持久化或组件拆分做任何改造，符合 M1 边界

## 2026-12-21 SaaS 化 M0 环境验证完成 ✅（主链路全通，三层根因已定位并修复）

- **结论：M0 通过**。Open SaaS 本地闭环全链路验收：落地页 → 注册（test-m0 账号落库，argon2 密码哈希）→ 邮箱验证（Dummy sender 触发 + 库内确认）→ 登录 → 进入 `/demo-app` 应用区（导航栏显示账号、Account Settings / Log Out 齐全）；Postgres 容器 13 张表迁移就绪
- **根因链（三层，均源码级定位）**：
  1. `wasp new -t saas`（CLI 0.26.2）实际拿到 **Open SaaS 0.21 时代模板**（`main.wasp` 声明 `version: "^0.21.0"`、openai 4 / zod 3）；正确模板在 `open-saas/releases/download/wasp-v0.26-template/`，CLI 内置拉取器网络超时后未正确回退
  2. 旧模板缺 `"@wasp.sh/spec": "file:.wasp/spec"` devDependency → `node_modules/@wasp.sh/spec` 软链永远建不出来 → `WaspSpecAvailable` 检查（版本须与 CLI 严格相等）死循环报 "Missing or stale dependencies"，且 `wasp install` 本身修不了它
  3. Wasp 0.25 起 DSL `main.wasp` 已废弃（仅支持 `main.wasp.ts`）→ 旧模板在新 CLI 下无法编译
- **修复**：curl 直下 wasp-v0.26-template tarball 绕开 CLI 拉取器 → 旧项目整体挪 `wuliao-workshop-saas-old-021` 留档 → 新模板解包至原路径（应用名/路径哈希不变，Postgres 容器直接复用）→ package.json 补 allowScripts 白名单（npm 11.21 安装脚本策略）→ `wasp install`（462 包）→ `wasp db migrate-dev`（编译 ✓ + 迁移 20261221024116 ✓）→ `wasp start`（vite :3000 / server :3001）
- **排查方法资产（可复用）**：CLI 二进制 strings 反查错误出处 → GitHub 拉对应版本源码（WaspSpecAvailable.hs / Install.hs / NodePackageFFI.hs）→ /tmp 全新项目对照实验隔离变量；`wasp doctor` 为环境体检首选
- **最终版本组合**：Wasp CLI **0.26.2** + Open SaaS **wasp-v0.26 模板**（0.24 起模板全面转向 Wasp Spec TS；`@wasp/cli` 旧包官方已标记 dead）
