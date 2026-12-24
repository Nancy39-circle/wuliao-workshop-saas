import { defineEnvValidationSchema } from "wasp/env";

import * as z from "zod";
import { authEnvSchema } from "./auth/env";
import { stripeEnvSchema } from "./payment/stripe/env";

// Wasp merges this schema with its built-in env var validations and uses it
// to validate `process.env` at server startup. Access the validated env vars
// with `import { env } from 'wasp/server'` instead of using `process.env` directly.
// https://wasp.sh/docs/project/env-vars#custom-env-var-validations
//
const integrationEnvSchema = z.object({
  ...stripeEnvSchema.shape,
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

// Vite client 不需要支付网关密钥（Stripe 走服务端会话）。
export const clientEnvValidationSchema = defineEnvValidationSchema(
  z.object({}),
);
