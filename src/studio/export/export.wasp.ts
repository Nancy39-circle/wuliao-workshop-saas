import { action, api, job, page, query, route, type Spec } from "@wasp.sh/spec";

import { ExportRenderPage } from "../ExportRenderPage" with { type: "ref" };
import { ExportsPage } from "../ExportsPage" with { type: "ref" };
import { runExportJob } from "./exportJob" with { type: "ref" };
import { downloadExport } from "./download" with { type: "ref" };
import {
  getMyExportJobs,
  requestExport,
  retryExportJob,
} from "./operations" with { type: "ref" };

export const exportSpec: Spec = [
  // M5 内部渲染引擎页：数据仅经 page.evaluate 注入，不接受 URL 参数（见 D15 安全说明）
  route("ExportRenderRoute", "/export-render", page(ExportRenderPage)),
  route("StudioExportsRoute", "/studio/exports", page(ExportsPage, { authRequired: true })),
  query(getMyExportJobs, {
    entities: ["User", "Team", "Membership", "ExportJob"],
  }),
  action(requestExport, {
    entities: ["User", "Team", "Membership", "ExportJob", "StudioDraft"],
  }),
  action(retryExportJob, {
    entities: ["User", "Team", "Membership", "ExportJob"],
  }),
  job(runExportJob, {
    executor: "PgBoss",
    entities: ["User", "ExportJob"],
  }),
  // ALL 而非 GET：Wasp 把自定义 api 路由的中间件绑在声明方法上，GET-only 时浏览器的
  // CORS 预检（OPTIONS）落到 Express 默认应答（无 Access-Control-* 头）→ 浏览器报
  // network error。ALL 生成的 router.all 让预检经过 [auth, cors] 链由 cors 应答；
  // handler 内对非 GET 返回 405 保持语义（预检不会到 handler，cors 直接 204）。
  api("ALL", "/api/exports/:jobId/download", downloadExport, {
    entities: ["User", "Team", "Membership", "ExportJob"],
    auth: true,
  }),
];
