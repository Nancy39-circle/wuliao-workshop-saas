// 打印交付单（从原 demo legacy/index.html renderSpecCanvas 平移，逐行对齐绘制逻辑）：
// 首页含样张缩略 + 生产参数 + 名单确认（每页 36 人），续页全部留给名单核对，末页含签字栏。
import type { CardRecord, StudioDraftData, ThemeDefinition } from './legacyBridge';
import { A4_SIZE, computeLayoutForType, getTotalPages, MATERIAL_TYPES } from './layout';
import { clipText, drawCard, roundRect, setFont } from './renderer';

const PER_PAGE = 36;

export function specSheetPageCount(cardCount: number): number {
  return Math.max(1, Math.ceil(cardCount / PER_PAGE));
}

export function renderSpecSheet(draft: StudioDraftData, theme: ThemeDefinition, pageIdx = 0, scale = 3): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.round(A4_SIZE.w * scale);
  cv.height = Math.round(A4_SIZE.h * scale);
  const ctx = cv.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }
  ctx.scale(scale, scale);
  const spec = MATERIAL_TYPES[draft.type];
  const pages = getTotalPages(draft.cards.length, computeLayoutForType(draft.type).perPage);
  const specPages = specSheetPageCount(draft.cards.length);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_SIZE.w, A4_SIZE.h);

  // 头部
  const g = ctx.createLinearGradient(0, 0, A4_SIZE.w, 34);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(1, '#251a4d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, A4_SIZE.w, 34);
  ctx.fillStyle = '#6366f1';
  ctx.fillRect(0, 34, A4_SIZE.w, 1.1);

  ctx.fillStyle = '#ffffff';
  setFont(ctx, 6.6, 700);
  ctx.fillText(pageIdx === 0 ? '活动物料生产交付单' : '活动物料生产交付单（续）', 16, 15);
  setFont(ctx, 2.9, 400);
  ctx.fillStyle = '#a5b4fc';
  if (pageIdx === 0) {
    ctx.fillText(`${draft.event}  ·  ${draft.date}  ·  ${draft.sub || ''}`, 16, 22.5);
  } else {
    ctx.fillText(`${draft.event}  ·  名单核对附页 ${pageIdx + 1} / ${specPages}`, 16, 22.5);
  }

  ctx.textAlign = 'right';
  setFont(ctx, 2.8, 500);
  ctx.fillStyle = '#818cf8';
  ctx.fillText('PRODUCTION ORDER', A4_SIZE.w - 16, 13);
  setFont(ctx, 2.6, 400);
  ctx.fillStyle = '#64748b';
  ctx.fillText('物料工坊自动生成', A4_SIZE.w - 16, 19);
  ctx.textAlign = 'left';

  // 缩略样张与生产参数仅首页呈现（续页全部留给名单核对）
  let thumbH = 0;
  let listTop: number;
  if (pageIdx === 0) {
    const thumbW = 62;
    thumbH = thumbW * spec.h / spec.w;
    const first: CardRecord = draft.cards[0] ?? { name: '张示例', org: '示例单位', title: '嘉宾', seat: 'A-01', no: '001' };
    const tx = A4_SIZE.w - 16 - thumbW, ty = 42;
    ctx.save();
    ctx.fillStyle = '#f1f5f9';
    roundRect(ctx, tx - 3, ty - 3, thumbW + 6, thumbH + 6, 2);
    ctx.fill();
    ctx.restore();
    drawCard(ctx, first, tx, ty, thumbW, thumbH, theme, draft);
    ctx.fillStyle = '#94a3b8';
    setFont(ctx, 2.3, 400);
    ctx.textAlign = 'center';
    ctx.fillText('样张 · 实际尺寸以参数为准', tx + thumbW / 2, ty + thumbH + 6);
    ctx.textAlign = 'left';

    // 生产参数
    const leftW = A4_SIZE.w - 16 - 10 - thumbW - 8;
    let y = 45;
    setFont(ctx, 3.4, 700);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('01  生产参数', 16, y);
    y += 5.4;

    const rows = [
      ['物料类型', `${spec.name}（${draft.cards.length} 位参会人）`],
      ['成品尺寸', `${spec.w} × ${spec.h} mm`],
      ['排版页数', `A4 ${pages} 页 · 每页 ${computeLayoutForType(draft.type).perPage} 张`],
      ['纸张建议', spec.paper],
      ['工艺要求', spec.finish],
      ['出血设置', '3 mm 出血，文件含裁切线'],
      ['色彩模式', 'CMYK 印刷色（屏幕预览为 RGB 近似）'],
      ['名单来源', draft.fields.length ? '已识别字段：' + draft.fields.join(' / ') : '仅姓名列'],
    ];
    rows.forEach(([label, value], i) => {
      if (i % 2 === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(16, y - 3.4, leftW, 6.6);
      }
      setFont(ctx, 2.6, 400);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(label, 19, y);
      setFont(ctx, 2.7, 500);
      ctx.fillStyle = '#1e293b';
      ctx.fillText(clipText(ctx, value, leftW - 30), 42, y);
      y += 6.6;
    });

    listTop = Math.max(118, ty + thumbH + 12);
    setFont(ctx, 3.4, 700);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('02  名单确认', 16, listTop);
  } else {
    listTop = 48;
    setFont(ctx, 3.4, 700);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('02  名单确认（续）', 16, listTop);
  }
  setFont(ctx, 2.4, 400);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`共 ${draft.cards.length} 人 · 请核对姓名与座位号`, 48, listTop);
  listTop += 4.5;

  const shown = draft.cards.slice(pageIdx * PER_PAGE, pageIdx * PER_PAGE + PER_PAGE);
  const startNo = pageIdx * PER_PAGE;
  const perCol = Math.ceil(shown.length / 2) || 1;
  const colBlocks = [shown.slice(0, perCol), shown.slice(perCol)];
  const blockW = (A4_SIZE.w - 32 - 6) / 2;
  const rowH = 5.0;

  colBlocks.forEach((block, bi) => {
    const bx = 16 + bi * (blockW + 6);
    let by = listTop;
    // 表头
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx, by, blockW, 5.6);
    ctx.fillStyle = '#ffffff';
    setFont(ctx, 2.4, 500);
    ctx.fillText('序号', bx + 2, by + 3.9);
    ctx.fillText('姓名', bx + 13, by + 3.9);
    ctx.fillText('单位', bx + 34, by + 3.9);
    ctx.textAlign = 'right';
    ctx.fillText('座位', bx + blockW - 2, by + 3.9);
    ctx.textAlign = 'left';
    by += 5.6;

    block.forEach((card, i) => {
      if (i % 2 === 0) {
        ctx.fillStyle = '#f6f8fb';
        ctx.fillRect(bx, by, blockW, rowH);
      }
      setFont(ctx, 2.5, 400);
      ctx.fillStyle = '#334155';
      ctx.fillText(String(startNo + i + 1 + bi * perCol).padStart(2, '0'), bx + 2, by + 3.5);
      ctx.fillStyle = '#0f172a';
      setFont(ctx, 2.55, 500);
      ctx.fillText(clipText(ctx, card.name, 18), bx + 13, by + 3.5);
      setFont(ctx, 2.45, 400);
      ctx.fillStyle = '#475569';
      ctx.fillText(clipText(ctx, card.org || '—', 30), bx + 34, by + 3.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.fillText(card.seat || '—', bx + blockW - 2, by + 3.5);
      ctx.textAlign = 'left';
      by += rowH;
    });
  });

  if (pageIdx === 0 && draft.cards.length > PER_PAGE) {
    ctx.fillStyle = '#94a3b8';
    setFont(ctx, 2.4, 400);
    ctx.fillText(`名单共 ${draft.cards.length} 人，完整核对见附页（共 ${specPages} 页）`, 16, listTop + perCol * rowH + 11);
  }

  // 底部：末页含签字栏；其余附页标注续页
  const fy = A4_SIZE.h - 16;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(16, fy); ctx.lineTo(A4_SIZE.w - 16, fy); ctx.stroke();
  setFont(ctx, 2.5, 400);
  ctx.fillStyle = '#94a3b8';
  if (pageIdx === specPages - 1) {
    ctx.fillText('交付文件：A4 排版 PDF / PNG（含裁切线） · 请按裁切线裁切', 16, fy + 6);
    ctx.fillText('确认签字：________________', A4_SIZE.w - 84, fy + 6);
  } else {
    ctx.fillText(`第 ${pageIdx + 1} / ${specPages} 页 · 下一页继续核对`, 16, fy + 6);
    ctx.textAlign = 'right';
    ctx.fillText('确认签字栏见末页', A4_SIZE.w - 16, fy + 6);
    ctx.textAlign = 'left';
  }
  return cv;
}
