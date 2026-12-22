// M5 导出操作：触发导出（快照草稿）、失败重试、导出历史查询。
import { HttpError } from "wasp/server";
import type { ExportJob } from "wasp/entities";
import type { GetMyExportJobs, RequestExport, RetryExportJob } from "wasp/server/operations";
import { runExportJob } from "wasp/server/jobs";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../../server/validation";
import { studioDraftDataSchema } from "../operations";

const requestExportInputSchema = z.object({
  format: z.enum(["png", "pdf"]),
});

const retryExportJobInputSchema = z.object({
  jobId: z.string().min(1),
});

export type ExportJobPayload = {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  format: string;
  status: string;
  attempts: number;
  pageCount: number | null;
  fileName: string | null;
  error: string | null;
};

type ExportJobRecord = Pick<
  ExportJob,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "title"
  | "format"
  | "status"
  | "attempts"
  | "pageCount"
  | "fileName"
  | "error"
>;

function toExportJobPayload(job: ExportJobRecord): ExportJobPayload {
  return {
    id: job.id,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    title: job.title,
    format: job.format,
    status: job.status,
    attempts: job.attempts,
    pageCount: job.pageCount,
    fileName: job.fileName,
    error: job.error,
  };
}

export const getMyExportJobs: GetMyExportJobs<
  void,
  ExportJobPayload[]
> = async (_args, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const jobs = await context.entities.ExportJob.findMany({
    where: { userId: context.user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return jobs.map(toExportJobPayload);
};

export const requestExport: RequestExport<
  z.infer<typeof requestExportInputSchema>,
  { id: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { format } = ensureArgsSchemaOrThrowHttpError(
    requestExportInputSchema,
    rawArgs,
  );

  const draft = await context.entities.StudioDraft.findFirst({
    where: { userId: context.user.id },
    orderBy: { updatedAt: "desc" },
  });
  if (!draft) {
    throw new HttpError(400, "请先在物料工坊中输入名单并保存草稿");
  }

  // 快照校验：坏草稿在入队前拒绝，而不是在 Worker 里失败
  const draftSnapshot = studioDraftDataSchema.parse(draft.editorStateJson);

  const job = await context.entities.ExportJob.create({
    data: {
      user: { connect: { id: context.user.id } },
      title: draft.title,
      format,
      status: "pending",
      draftJson: draftSnapshot,
    },
  });

  await runExportJob.submit({ jobId: job.id });
  return { id: job.id };
};

export const retryExportJob: RetryExportJob<
  z.infer<typeof retryExportJobInputSchema>,
  { id: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { jobId } = ensureArgsSchemaOrThrowHttpError(
    retryExportJobInputSchema,
    rawArgs,
  );

  const job = await context.entities.ExportJob.findUnique({
    where: { id: jobId },
  });
  if (!job || job.userId !== context.user.id) {
    throw new HttpError(404, "导出任务不存在");
  }
  if (job.status !== "failed") {
    throw new HttpError(409, "仅失败的任务可重试");
  }

  await context.entities.ExportJob.update({
    where: { id: job.id },
    data: { status: "pending", error: null },
  });

  await runExportJob.submit({ jobId: job.id });
  return { id: job.id };
};
