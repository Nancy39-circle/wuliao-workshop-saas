-- CreateTable
CREATE TABLE "StudioDraft" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "lastMaterialType" TEXT NOT NULL,
    "lastThemeKey" TEXT NOT NULL,
    "editorStateJson" JSONB NOT NULL,

    CONSTRAINT "StudioDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioDraft_userId_updatedAt_idx" ON "StudioDraft"("userId", "updatedAt");

-- AddForeignKey
ALTER TABLE "StudioDraft" ADD CONSTRAINT "StudioDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
