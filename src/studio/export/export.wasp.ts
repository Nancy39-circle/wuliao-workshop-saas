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
  api("GET", "/api/exports/:jobId/download", downloadExport, {
    entities: ["User", "Team", "Membership", "ExportJob"],
    auth: true,
  }),
];
