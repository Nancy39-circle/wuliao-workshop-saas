// e2e 邮箱验证兜底（CI 环境用）：本地优先 docker 容器直改（见 teams.spec.ts），
// 托管 runner 没有 wasp dev 容器，改用 job 提供的 DATABASE_URL + Prisma 直连。
// 用法：node tests/e2e/helpers/force-email-verified.mjs <email>
import { PrismaClient } from '@prisma/client';

const email = process.argv[2];
if (!email) {
  console.error('用法：node tests/e2e/helpers/force-email-verified.mjs <email>');
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  await prisma.$executeRaw`
    UPDATE "AuthIdentity"
    SET "providerData" = jsonb_set("providerData"::jsonb, '{isEmailVerified}', 'true'::jsonb)::text
    WHERE "providerUserId" = ${email} AND "providerName" = 'email'
  `;
} finally {
  await prisma.$disconnect();
}
