import { app, page, route } from "@wasp.sh/spec";

import { App } from "./src/client/App" with { type: "ref" };
import { NotFoundPage } from "./src/client/components/NotFoundPage" with { type: "ref" };
import {
  clientEnvValidationSchema,
  serverEnvValidationSchema,
} from "./src/env" with { type: "ref" };
import { LandingPage } from "./src/landing-page/LandingPage" with { type: "ref" };
import { seedDemoData } from "./src/server/scripts/seedDemoData" with { type: "ref" };
import { localDemoMiddlewareConfig } from "./src/server/localDemo" with { type: "ref" };
import { StudioPage } from "./src/studio/StudioPage" with { type: "ref" };
import { studioSpec } from "./src/studio/studio.wasp";
import { exportSpec } from "./src/studio/export/export.wasp";
import { teamsSpec } from "./src/teams/teams.wasp";

import { adminSpec } from "./src/admin/admin.wasp";
import { analyticsSpec } from "./src/analytics/analytics.wasp";
import { authConfig, authSpec } from "./src/auth/auth.wasp";
import { head } from "./src/client/head.wasp";
import { demoAiAppSpec } from "./src/demo-ai-app/demo-ai-app.wasp";
import { fileUploadSpec } from "./src/file-upload/file-upload.wasp";
import { paymentSpec } from "./src/payment/payment.wasp";
import { emailSender } from "./src/server/emailSender.wasp";
import { userSpec } from "./src/user/user.wasp";

export default app({
  name: "OpenSaaS",
  wasp: { version: "^0.26.1" },
  title: "My Open SaaS App",
  head,
  auth: authConfig,
  db: {
    // Run `wasp db seed` to seed the database with the seed functions below:
    seeds: [
      // M7：演示账号（demo@wuliao.local / Wuliao!Demo2026）+ 个人默认团队 + 示例草稿（18 人名单）。
      // 幂等，dev / Docker 演示栈 / CI e2e 共用。
      seedDemoData,
    ],
  },
  client: {
    rootComponent: App,
    envValidationSchema: clientEnvValidationSchema,
  },
  server: {
    envValidationSchema: serverEnvValidationSchema,
    middlewareConfigFn: localDemoMiddlewareConfig,
  },
  emailSender,
  spec: [
    // Prerendering routes with static content creates HTML files at build time that are served immediately,
    // improving SEO, search engine/AI crawling, and performance: https://wasp.sh/docs/advanced/prerendering
    route("LandingPageRoute", "/", page(LandingPage), { prerender: true }),
    route("StudioRoute", "/studio", page(StudioPage, { authRequired: true })),
    route("NotFoundRoute", "*", page(NotFoundPage)),
    authSpec,
    userSpec,
    demoAiAppSpec,
    paymentSpec,
    fileUploadSpec,
    analyticsSpec,
    adminSpec,
    studioSpec,
    exportSpec,
    teamsSpec,
  ],
});
