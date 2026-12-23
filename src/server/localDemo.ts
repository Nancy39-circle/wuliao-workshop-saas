import { env, type MiddlewareConfigFn } from "wasp/server";

const disabledPaths = new Set([
  "/auth/email/signup",
  "/auth/email/request-password-reset",
  "/payments-webhook",
  "/operations/generate-checkout-session",
  "/operations/get-customer-portal-url",
  "/operations/generate-gpt-response",
  "/operations/add-file-to-db",
  "/operations/create-file-upload-url",
  "/operations/get-download-file-signed-url",
  "/operations/delete-file",
]);

export const localDemoMiddlewareConfig: MiddlewareConfigFn = (config) => {
  if (env.WULIAO_LOCAL_DEMO === "true") {
    config.set("local-demo", (req, res, next) => {
      const path = req.originalUrl.split("?", 1)[0].toLowerCase().replace(/\/$/, "");
      if (disabledPaths.has(path)) {
        res.status(503).json({ message: "This integration is disabled in the local demo." });
        return;
      }
      next();
    });
  }
  return config;
};
