-- M6 多租户：Team / Membership 建表；StudioDraft / ExportJob 挂 teamId。
-- 注意：teamId 先以可空列加入，backfill 存量数据（每个用户一个个人默认团队）后再设 NOT NULL，
-- 直接按 schema 生成 NOT NULL 会让有存量数据的表迁移失败，故本迁移手写。

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Team_ownerId_idx" ON "Team"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_teamId_key" ON "Membership"("userId", "teamId");

-- CreateIndex
CREATE INDEX "Membership_teamId_idx" ON "Membership"("teamId");

-- AddColumn（先可空）
ALTER TABLE "StudioDraft" ADD COLUMN "teamId" TEXT;
ALTER TABLE "ExportJob" ADD COLUMN "teamId" TEXT;

-- Backfill：为每个存量用户建「个人默认团队」并成为 owner
INSERT INTO "Team" ("id", "createdAt", "name", "ownerId")
SELECT
    gen_random_uuid()::text,
    CURRENT_TIMESTAMP,
    COALESCE("username", split_part("email", '@', 1), '我的') || ' 的团队',
    "id"
FROM "User";

INSERT INTO "Membership" ("id", "createdAt", "userId", "teamId", "role")
SELECT gen_random_uuid()::text, CURRENT_TIMESTAMP, "ownerId", "id", 'owner'
FROM "Team";

-- Backfill：存量草稿与导出任务归属创建者的默认团队
UPDATE "StudioDraft"
SET "teamId" = "Membership"."teamId"
FROM "Membership"
WHERE "Membership"."userId" = "StudioDraft"."userId" AND "Membership"."role" = 'owner';

UPDATE "ExportJob"
SET "teamId" = "Membership"."teamId"
FROM "Membership"
WHERE "Membership"."userId" = "ExportJob"."userId" AND "Membership"."role" = 'owner';

-- SetNotNull
ALTER TABLE "StudioDraft" ALTER COLUMN "teamId" SET NOT NULL;
ALTER TABLE "ExportJob" ALTER COLUMN "teamId" SET NOT NULL;

-- CreateIndex
CREATE INDEX "StudioDraft_teamId_updatedAt_idx" ON "StudioDraft"("teamId", "updatedAt");

-- CreateIndex
CREATE INDEX "ExportJob_teamId_createdAt_idx" ON "ExportJob"("teamId", "createdAt");

-- AddForeignKey
ALTER TABLE "Team" ADD CONSTRAINT "Team_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioDraft" ADD CONSTRAINT "StudioDraft_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExportJob" ADD CONSTRAINT "ExportJob_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
