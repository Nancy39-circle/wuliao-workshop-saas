import { type EmailSender } from "@wasp.sh/spec";

// M7（D25）：生产构建禁止 Dummy provider（wasp build 硬校验），切到 SendGrid 占位配置。
// 实际邮件发送在本产品当前阶段不会发生：dev 与演示栈均设 SKIP_EMAIL_VERIFICATION_IN_DEV=true
// （注册即验证，无邮件）；密码重置等真实发信场景接入前，需在 .env.server 配置有效 SENDGRID_API_KEY。
// Dummy 仅 dev 可用的原注释见 git 历史（模板默认值）。
export const emailSender: EmailSender = {
  provider: "SendGrid",
  defaultFrom: {
    name: "物料工坊",
    email: "noreply@wuliao.example.com",
  },
};
