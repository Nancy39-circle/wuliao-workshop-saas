// M5 服务端导出专用渲染页（D15）：无 UI、无 URL 参数数据。
// 数据仅由导出 Worker 通过 page.evaluate 注入，公网访问仅见占位文本，不泄露任何内容。
import { useEffect } from 'react';
import { renderSheetToCanvas } from './renderer';
import { computeLayoutForType } from './layout';
import { getThemeForDraft } from './themes';
import type { StudioDraftData } from './legacyBridge';

type ExportFormat = 'png' | 'pdf';

type RenderResult = {
  dataUrls: string[];
  pageCount: number;
};

type ExportBridge = {
  render: (draft: StudioDraftData, format: ExportFormat, scale?: number) => Promise<RenderResult>;
};

declare global {
  interface Window {
    __WULIAO_EXPORT__?: ExportBridge;
  }
}

const PDF_MIME = 'image/jpeg';
const PDF_JPEG_QUALITY = 0.94; // 与 legacy 打印路径一致（fix 见 D15：分辨率 6→12px/mm 升级为印刷级）
const PNG_MIME = 'image/png';

async function renderDraft(draft: StudioDraftData, format: ExportFormat, scale = 12): Promise<RenderResult> {
  const theme = getThemeForDraft(draft);
  const layout = computeLayoutForType(draft.type);
  const pageCount = Math.max(1, Math.ceil(draft.cards.length / layout.perPage));

  const root = document.getElementById('export-root');
  if (!root) {
    throw new Error('#export-root missing');
  }
  root.innerHTML = '';

  const dataUrls: string[] = [];
  const images: HTMLImageElement[] = [];
  for (let pageIdx = 0; pageIdx < pageCount; pageIdx++) {
    const canvas = renderSheetToCanvas({
      scale,
      pageIdx,
      cards: draft.cards,
      materialType: draft.type,
      theme,
      state: draft,
    });
    const dataUrl =
      format === 'pdf'
        ? canvas.toDataURL(PDF_MIME, PDF_JPEG_QUALITY)
        : canvas.toDataURL(PNG_MIME);
    dataUrls.push(dataUrl);

    if (format === 'pdf') {
      const img = new Image();
      img.src = dataUrl;
      root.appendChild(img);
      images.push(img);
    }
  }

  // PDF 模式等待位图全部解码完成，Worker 随后直接 page.pdf()（打印 CSS 见下方 <style>）
  await Promise.all(images.map((img) => img.decode()));

  return { dataUrls, pageCount };
}

export function ExportRenderPage() {
  useEffect(() => {
    window.__WULIAO_EXPORT__ = { render: renderDraft };
    return () => {
      delete window.__WULIAO_EXPORT__;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <style>{`
        @page { size: A4; margin: 0 }
        #export-root { display: none }
        @media print {
          body * { visibility: hidden }
          #export-root, #export-root * { visibility: visible }
          #export-root { display: block; position: absolute; left: 0; top: 0 }
          #export-root img { width: 210mm; height: 297mm; display: block; page-break-after: always }
          #export-root img:last-child { page-break-after: auto }
        }
      `}</style>
      <p className="text-slate-400 text-sm">物料工坊导出渲染引擎（内部页面，无可用操作）</p>
      <div id="export-root" />
    </div>
  );
}
