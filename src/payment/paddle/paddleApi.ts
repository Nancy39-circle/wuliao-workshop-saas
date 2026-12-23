import { Environment, Paddle } from "@paddle/paddle-node-sdk";
import { env } from "wasp/server";
import { paddleEnvSchema } from "./env";

export const paddleApi = new Paddle(paddleEnvSchema.parse(env).PADDLE_API_KEY, {
  environment:
    env.PADDLE_SANDBOX_MODE === "true"
      ? Environment.sandbox
      : Environment.production,
});
