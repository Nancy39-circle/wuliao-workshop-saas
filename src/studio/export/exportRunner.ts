// M5 服务端导出核心（D15）：Playwright 无头 Chromium 打开 /export-render，
// evaluate 注入草稿快照，复用 src/studio/renderer 的 renderSheetToCanvas 出图。
// PNG：单页直出 PNG；多页打 store-only ZIP（D13 平移）。PDF：Chromium 打印引擎（@page A4）。
import { mkdir, rename, rm, writeFile } from 'fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'path';
import { chromium } from 'playwright';

import type { StudioDraftData } from '../legacyBridge';
import { withTimeout } from './withTimeout';
import { makeZip } from './zip';

export type ExportFormat = 'png' | 'pdf';

const RENDER_SCALE = 12; // px/mm ≈ 305dpi，印刷级（legacy 打印路径为 6，此处为统一出图升级，见 D15）

// 导出页导航、渲染、打印和暂存共享 deadline；浏览器启动另有超时。
export function getExportTimeoutMs(): number {
  const raw = Number(process.env.EXPORT_JOB_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 180_000;
}

function getExportsDir(): string {
  return process.env.EXPORTS_DIR || path.join(process.cwd(), '.data', 'exports');
}

function getAppUrl(): string {
  return process.env.EXPORT_APP_URL || 'http://localhost:3000';
}

function dataUrlToBuffer(dataUrl: string): { buffer: Buffer; mime: string } {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    throw new Error('invalid data URL');
  }
  const meta = dataUrl.slice(0, commaIdx);
  const mime = (meta.match(/^data:([^;]+)/) || [])[1] || 'application/octet-stream';
  return { buffer: Buffer.from(dataUrl.slice(commaIdx + 1), 'base64'), mime };
}

type ExportBridgeWindow = {
  __WULIAO_EXPORT__?: {
    render: (
      draft: StudioDraftData,
      format: 'png' | 'pdf',
      scale?: number,
    ) => Promise<{ dataUrls: string[]; pageCount: number }>;
  };
};

export async function runExportToFile(args: {
  jobId: string;
  draft: StudioDraftData;
  format: ExportFormat;
}): Promise<{ pageCount: number; fileName: string; title: string }> {
  const exportsDir = getExportsDir();
  await mkdir(exportsDir, { recursive: true });

  const browser = await chromium.launch({ timeout: 30_000 });
  const tempPath = path.join(exportsDir, `.${args.jobId}-${randomUUID()}.tmp`);
  let pendingWrite: Promise<void> | undefined;
  try {
    const result = await withTimeout(getExportTimeoutMs(), '导出', async (signal) => {
      async function stage(buffer: Buffer | Uint8Array) {
        signal.throwIfAborted();
        pendingWrite = writeFile(tempPath, buffer, { signal });
        await pendingWrite;
      }
      const page = await browser.newPage();
      const response = await page.goto(`${getAppUrl()}/export-render`, { waitUntil: 'load', timeout: 30_000 });
      if (!response?.ok()) throw new Error(`渲染页请求失败（${response?.status() ?? '无响应'}）`);
      await page.waitForFunction(() => window.__WULIAO_EXPORT__ != null, null, { timeout: 15_000 });
      const { dataUrls, pageCount } = await page.evaluate(
        ({ draft, format }) => {
          const bridge = (window as unknown as ExportBridgeWindow).__WULIAO_EXPORT__;
          if (!bridge) {
            throw new Error('export bridge missing');
          }
          return bridge.render(draft, format, 12);
        },
        { draft: args.draft, format: args.format },
      );

      if (args.format === 'pdf') {
        const pdfBuffer = await page.pdf({
          width: '210mm',
          height: '297mm',
          printBackground: true,
          preferCSSPageSize: true,
        });
        const fileName = `${args.jobId}.pdf`;
        await stage(pdfBuffer);
        return { pageCount, fileName, title: 'PDF' };
      }

      if (dataUrls.length === 1) {
        const { buffer } = dataUrlToBuffer(dataUrls[0]);
        const fileName = `${args.jobId}.png`;
        await stage(buffer);
        return { pageCount, fileName, title: 'PNG' };
      }

      const entries = dataUrls.map((url, i) => ({
        name: `page-${String(i + 1).padStart(2, '0')}.png`,
        data: new Uint8Array(dataUrlToBuffer(url).buffer),
      }));
      const zipBuffer = makeZip(entries);
      const fileName = `${args.jobId}.zip`;
      await stage(zipBuffer);
      return { pageCount, fileName, title: `ZIP(${dataUrls.length}页)` };
    });
    await rename(tempPath, path.join(exportsDir, result.fileName));
    return result;
  } finally {
    await browser.close().catch(() => undefined);
    if (pendingWrite) {
      await pendingWrite.catch(() => undefined);
      await rm(tempPath, { force: true });
    }
  }
}

export function getExportFilePath(fileName: string): string {
  // 文件名由本模块生成（jobId + 扩展名），拒绝路径穿越
  if (!/^[a-f0-9-]+\.(pdf|png|zip)$/.test(fileName)) {
    throw new Error('invalid export file name');
  }
  return path.join(getExportsDir(), fileName);
}
