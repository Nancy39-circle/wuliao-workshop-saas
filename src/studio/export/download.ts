// M5 导出下载 API（D16）：鉴权后流式返回本地磁盘产物。
// M6 团队化：归属校验改为团队成员资格（非成员 404，不暴露任务存在性）。
import { createReadStream } from "fs";
import type { DownloadExport } from "wasp/server/api";
import { getExportFilePath } from "./exportRunner";

const MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".zip": "application/zip",
};

export const downloadExport: DownloadExport = async (req, res, context) => {
  const jobId = req.params?.jobId;
  if (!context.user || typeof jobId !== "string") {
    res.status(401).json({ error: "unauthorized" });
    return;
  }

  // 路由声明为 ALL（为让 CORS 预检过中间件链），仅 GET 提供下载，其余 405
  if (req.method !== "GET") {
    res.status(405).json({ error: "method not allowed" });
    return;
  }

  const job = await context.entities.ExportJob.findUnique({
    where: { id: jobId },
  });
  if (!job) {
    res.status(404).json({ error: "export job not found" });
    return;
  }

  const membership = await context.entities.Membership.findUnique({
    where: {
      userId_teamId: { userId: context.user.id, teamId: job.teamId },
    },
  });
  if (!membership) {
    res.status(404).json({ error: "export job not found" });
    return;
  }
  if (job.status !== "done" || !job.fileName) {
    res.status(409).json({ error: `export is ${job.status}` });
    return;
  }

  let filePath: string;
  try {
    filePath = getExportFilePath(job.fileName);
  } catch {
    res.status(500).json({ error: "invalid export file" });
    return;
  }

  const ext = job.fileName.slice(job.fileName.lastIndexOf("."));
  res.setHeader("Content-Type", MIME_BY_EXTENSION[ext] || "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="${job.fileName}"`);
  createReadStream(filePath).pipe(res);
};
