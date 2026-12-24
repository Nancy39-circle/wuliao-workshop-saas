import { type EmailSender } from "@wasp.sh/spec";

// Wasp 仍要求邮件提供方。Docker 演示构建只配置容器内的 SMTP 收件服务。
export const emailSender: EmailSender = {
  provider: process.env.REACT_APP_WULIAO_LOCAL_DEMO === "true"
    ? (process.env.WULIAO_E2E === "true" ? "Dummy" : "SMTP")
    : "SendGrid",
  defaultFrom: {
    name: "物料工坊",
    email: "noreply@wuliao.example.com",
  },
};
