// 客户端本地导出（从原 demo legacy/index.html 平移）：当前页 PNG、全部 PNG 打 ZIP、
// 浏览器打印 PDF（@page A4）、打印交付单。绘制复用 renderer / specSheet，ZIP 复用 D13 实现。
import type { StudioDraftData, ThemeDefinition } from './legacyBridge';
import { computeLayoutForType, getTotalPages, MATERIAL_TYPES } from './layout';
import { renderSheetToCanvas } from './renderer';
import { renderSpecSheet, specSheetPageCount } from './specSheet';
import { makeZip } from './export/zip';

const PNG_SCALE = 7;      // 与原 demo 下载分辨率一致（7px/mm）
const PRINT_SCALE = 6;    // 与原 demo 打印路径一致
const JPEG_QUALITY = 0.94;

export function safeName(text: string): string {
  return (text || '活动物料').replace(/[\\/:*?"<>|\s]+/g, '-');
}

function canvasToBlob(cv: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    cv.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('无法生成图片'))), type, quality);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function printHTML(html: string) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) {
    frame.remove();
    throw new Error('无法创建打印窗口');
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } finally {
      setTimeout(() => frame.remove(), 60_000);
    }
  }, 600);
}

function pagesToPrintHTML(dataUrls: string[], title: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title><style>
    @page{size:A4;margin:0}
    html,body{margin:0;padding:0}
    img{width:210mm;height:297mm;display:block;page-break-after:always}
    img:last-child{page-break-after:auto}
  </style></head><body>${dataUrls.map((src) => `<img src="${src}">`).join('')}</body></html>`;
}

export async function downloadCurrentPagePng(draft: StudioDraftData, theme: ThemeDefinition, pageIdx: number): Promise<void> {
  const spec = MATERIAL_TYPES[draft.type];
  const cv = renderSheetToCanvas({ scale: PNG_SCALE, pageIdx, cards: draft.cards, materialType: draft.type, theme, state: draft });
  const blob = await canvasToBlob(cv);
  downloadBlob(blob, `${safeName(draft.event)}-${spec.name}-第${pageIdx + 1}页.png`);
}

export async function downloadAllZip(
  draft: StudioDraftData,
  theme: ThemeDefinition,
  onProgress?: (message: string) => void,
): Promise<void> {
  const pages = getTotalPages(draft.cards.length, computeLayoutForType(draft.type).perPage);
  const spec = MATERIAL_TYPES[draft.type];
  onProgress?.(`正在生成 ${pages} 页，请稍候…`);
  const files: { name: string; data: Uint8Array }[] = [];
  for (let page = 0; page < pages; page++) {
    const cv = renderSheetToCanvas({ scale: PNG_SCALE, pageIdx: page, cards: draft.cards, materialType: draft.type, theme, state: draft });
    const blob = await canvasToBlob(cv);
    files.push({
      name: `${safeName(draft.event)}-${spec.name}-第${page + 1}页.png`,
      data: new Uint8Array(await blob.arrayBuffer()),
    });
  }
  downloadBlob(new Blob([makeZip(files)], { type: 'application/zip' }), `${safeName(draft.event)}-${spec.name}-全部${pages}页.zip`);
  onProgress?.(`已导出 ${pages} 页 ZIP（单文件，避免浏览器拦截）`);
}

export function printSheetPages(draft: StudioDraftData, theme: ThemeDefinition): void {
  const pages = getTotalPages(draft.cards.length, computeLayoutForType(draft.type).perPage);
  const dataUrls: string[] = [];
  for (let page = 0; page < pages; page++) {
    const cv = renderSheetToCanvas({ scale: PRINT_SCALE, pageIdx: page, cards: draft.cards, materialType: draft.type, theme, state: draft });
    dataUrls.push(cv.toDataURL('image/jpeg', JPEG_QUALITY));
  }
  printHTML(pagesToPrintHTML(dataUrls, `${safeName(draft.event)}-打印`));
}

export function printSpecSheets(draft: StudioDraftData, theme: ThemeDefinition): void {
  const specPages = specSheetPageCount(draft.cards.length);
  const dataUrls: string[] = [];
  for (let page = 0; page < specPages; page++) {
    const cv = renderSpecSheet(draft, theme, page, 3);
    dataUrls.push(cv.toDataURL('image/jpeg', JPEG_QUALITY));
  }
  printHTML(pagesToPrintHTML(dataUrls, `${safeName(draft.event)}-交付单`));
}
