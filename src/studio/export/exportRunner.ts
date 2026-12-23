// M5 服务端导出核心（D15）：Playwright 无头 Chromium 打开 /export-render，
// evaluate 注入草稿快照，复用 src/studio/renderer 的 renderSheetToCanvas 出图。
// PNG：单页直出 PNG；多页打 store-only ZIP（D13 平移）。PDF：Chromium 打印引擎（@page A4）。
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { chromium } from 'playwright';

import type { StudioDraftData } from '../legacyBridge';
import { withTimeout } from './withTimeout';
import { makeZip } from './zip';

export type ExportFormat = 'png' | 'pdf';

const RENDER_SCALE = 12; // px/mm ≈ 305dpi，印刷级（legacy 打印路径为 6，此处为统一出图升级，见 D15）

// M7（D20 遗留项）：导出任务整体 deadline，渲染/打印/写盘任一环节卡死到点即失败，
// 避免任务永远停在「导出中」。超时后 finally 关浏览器会顺带终止挂起的 evaluate。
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

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${getAppUrl()}/export-render`, { waitUntil: 'load', timeout: 30_000 });
    await page.waitForFunction(() => (window as { __WULIAO_EXPORT__?: unknown }).__WULIAO_EXPORT__ != null, null, { timeout: 15_000 });

    return await withTimeout(getExportTimeoutMs(), '导出', async () => {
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
        await writeFile(path.join(exportsDir, fileName), pdfBuffer);
        return { pageCount, fileName, title: 'PDF' };
      }

      if (dataUrls.length === 1) {
        const { buffer } = dataUrlToBuffer(dataUrls[0]);
        const fileName = `${args.jobId}.png`;
        await writeFile(path.join(exportsDir, fileName), buffer);
        return { pageCount, fileName, title: 'PNG' };
      }

      const entries = dataUrls.map((url, i) => ({
        name: `page-${String(i + 1).padStart(2, '0')}.png`,
        data: new Uint8Array(dataUrlToBuffer(url).buffer),
      }));
      const zipBuffer = makeZip(entries);
      const fileName = `${args.jobId}.zip`;
      await writeFile(path.join(exportsDir, fileName), zipBuffer);
      return { pageCount, fileName, title: `ZIP(${dataUrls.length}页)` };
    });
  } finally {
    await browser.close().catch(() => undefined);
  }
}

export function getExportFilePath(fileName: string): string {
  // 文件名由本模块生成（jobId + 扩展名），拒绝路径穿越
  if (!/^[a-f0-9-]+\.(pdf|png|zip)$/.test(fileName)) {
    throw new Error('invalid export file name');
  }
  return path.join(getExportsDir(), fileName);
}
