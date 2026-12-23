// M5 导出 Worker（D15）：PgBoss job，消费 ExportJob 记录并调用 Playwright 无头导出。
import { type RunExportJob } from "wasp/server/jobs";
import { studioDraftDataSchema } from "../operations";
import type { StudioDraftData } from "../legacyBridge";
import { runExportToFile, type ExportFormat } from "./exportRunner";
import { ExportCircuit } from "./exportCircuit";

const exportCircuit = new ExportCircuit();

export const runExportJob: RunExportJob<
  { jobId: string },
  void
> = async (args, context) => {
  const job = await context.entities.ExportJob.findUnique({
    where: { id: args.jobId },
  });
  if (!job || job.status === "done") {
    return;
  }

  await context.entities.ExportJob.update({
    where: { id: job.id },
    data: { status: "running", attempts: { increment: 1 }, error: null },
  });

  try {
    // draftJson 为创建任务时的草稿快照（zod 再校验，坏数据转失败而非崩溃 Worker）
    const draft = studioDraftDataSchema.parse(job.draftJson) as StudioDraftData;
    const result = await exportCircuit.run(() => runExportToFile({
      jobId: job.id,
      draft,
      format: job.format as ExportFormat,
    }));
    await context.entities.ExportJob.update({
      where: { id: job.id },
      data: { status: "done", pageCount: result.pageCount, fileName: result.fileName },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await context.entities.ExportJob.update({
      where: { id: job.id },
      data: { status: "failed", error: message.slice(0, 500) },
    });
  }
};
