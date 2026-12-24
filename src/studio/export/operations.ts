// M5 导出操作（M6 团队化）：触发导出（快照草稿）、失败重试、导出历史查询。
// 隔离与权限：草稿/任务按 teamId 归属；导出与重试要求 export 权限（viewer 拒绝）；
// 月度配额在入队前断言（status=done 计数，失败不扣、重试不重复扣）。
import { HttpError } from "wasp/server";
import type { ExportJob } from "wasp/entities";
import type { GetMyExportJobs, RequestExport, RetryExportJob } from "wasp/server/operations";
import { runExportJob } from "wasp/server/jobs";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../../server/validation";
import { studioDraftDataSchema } from "../operations";
import {
  getTeamPlanTier,
  getTeamUsage,
  requireTeamPermission,
} from "../../teams/guards";
import { assertWithinLimits } from "../../teams/quota";

const requestExportInputSchema = z.object({
  teamId: z.string().min(1),
  format: z.enum(["png", "pdf"]),
  draftVersion: z.object({ id: z.string(), updatedAt: z.string() }).optional(),
});

const retryExportJobInputSchema = z.object({
  jobId: z.string().min(1),
});

const getMyExportJobsInputSchema = z.object({
  teamId: z.string().min(1),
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
  triggeredBy: string | null;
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
> & { user: { email: string | null; username: string | null } | null };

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
    triggeredBy: job.user?.email ?? job.user?.username ?? null,
  };
}

export const getMyExportJobs: GetMyExportJobs<
  z.infer<typeof getMyExportJobsInputSchema>,
  ExportJobPayload[]
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId } = ensureArgsSchemaOrThrowHttpError(
    getMyExportJobsInputSchema,
    rawArgs,
  );

  // 任意团队成员可查看团队导出历史（viewer 包含在内）
  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "view",
  );

  const jobs = await context.entities.ExportJob.findMany({
    where: { teamId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { email: true, username: true } } },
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

  const { teamId, format, draftVersion } = ensureArgsSchemaOrThrowHttpError(
    requestExportInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "export",
  );

  // 月度导出配额（D20）：仅 status=done 计入，失败与重试不重复扣
  const planTier = await getTeamPlanTier(context.entities, teamId);
  const usage = await getTeamUsage(context.entities, teamId);
  const exportCheck = assertWithinLimits(
    "monthlyExports",
    usage.monthlyExports + 1,
    planTier,
  );
  if (!exportCheck.ok) {
    throw new HttpError(402, exportCheck.message);
  }

  const draft = await context.entities.StudioDraft.findFirst({
    where: { teamId },
    orderBy: { updatedAt: "desc" },
  });
  if (!draft) {
    throw new HttpError(400, "请先在物料工坊中输入名单并保存草稿");
  }

  // 快照校验：坏草稿在入队前拒绝，而不是在 Worker 里失败
  if (draftVersion && (draft.id !== draftVersion.id || draft.updatedAt.toISOString() !== draftVersion.updatedAt)) {
    throw new HttpError(409, "团队草稿已有更新，暂未发起导出。");
  }
  const draftSnapshot = studioDraftDataSchema.parse(draft.editorStateJson);
  if (!draftSnapshot.cards.length) {
    throw new HttpError(400, "请先输入名单再导出。");
  }

  const job = await context.entities.ExportJob.create({
    data: {
      user: { connect: { id: context.user.id } },
      team: { connect: { id: teamId } },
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
  if (!job) {
    throw new HttpError(404, "导出任务不存在");
  }

  // 归属校验：非本团队成员拿到 jobId 一律 404；成员但无 export 权限（viewer）403
  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    job.teamId,
    "export",
  );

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
