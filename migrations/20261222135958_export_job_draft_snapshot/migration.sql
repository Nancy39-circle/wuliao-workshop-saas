/*
  Warnings:

  - Added the required column `draftJson` to the `ExportJob` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ExportJob" ADD COLUMN     "draftJson" JSONB NOT NULL;
