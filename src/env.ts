import { defineEnvValidationSchema } from "wasp/env";

import * as z from "zod";
import { googleAnalyticsEnvSchema, plausibleEnvSchema } from "./analytics/env";
import { authEnvSchema } from "./auth/env";
import { demoAiAppEnvSchema } from "./demo-ai-app/env";
import { fileUploadEnvSchema } from "./file-upload/env";
import { lemonSqueezyEnvSchema } from "./payment/lemonSqueezy/env";
import { paddleClientEnvSchema, paddleEnvSchema } from "./payment/paddle/env";
import { polarEnvSchema } from "./payment/polar/env";
import { stripeEnvSchema } from "./payment/stripe/env";

// Wasp merges this schema with its built-in env var validations and uses it
// to validate `process.env` at server startup. Access the validated env vars
// with `import { env } from 'wasp/server'` instead of using `process.env` directly.
// https://wasp.sh/docs/project/env-vars#custom-env-var-validations
//
const integrationEnvSchema = z.object({
  ...stripeEnvSchema.shape,
  ...lemonSqueezyEnvSchema.shape,
  ...polarEnvSchema.shape,
  ...paddleEnvSchema.shape,
  ...demoAiAppEnvSchema.shape,
  ...fileUploadEnvSchema.shape,
  ...plausibleEnvSchema.shape,
  ...googleAnalyticsEnvSchema.shape,
});

function addIntegrationIssues(schema: z.ZodObject, input: unknown, ctx: z.RefinementCtx) {
  const result = schema.safeParse(input);
  if (!result.success) {
    for (const issue of result.error.issues) ctx.addIssue({ ...issue });
  }
}

export const serverEnvValidationSchema = defineEnvValidationSchema(
  authEnvSchema.extend({
    ...integrationEnvSchema.partial().shape,
    WULIAO_LOCAL_DEMO: z.enum(["true", "false"]).optional(),
  }).superRefine((env, ctx) => {
    if (env.WULIAO_LOCAL_DEMO !== "true") {
      addIntegrationIssues(integrationEnvSchema, env, ctx);
    }
  }),
);

// Vite supplies this flag only for the static Docker demo client build.
export const clientEnvValidationSchema = defineEnvValidationSchema(
  paddleClientEnvSchema.partial().superRefine((env, ctx) => {
    if (import.meta.env?.REACT_APP_WULIAO_LOCAL_DEMO !== "true") {
      addIntegrationIssues(paddleClientEnvSchema, env, ctx);
    }
  }),
);
