import type { CardRecord, MaterialType, StudioDraftData, ThemeDefinition } from './legacyBridge';
import { A4_SIZE, computeLayoutForType } from './layout';
import qrcode from './qrcodeVendor.js';

export type RendererState = Pick<StudioDraftData, 'type' | 'event' | 'sub' | 'date' | 'showOrg' | 'showTitle' | 'showSeat' | 'showQR' | 'fields'>;

type RenderSheetArgs = {
  ctx: CanvasRenderingContext2D;
  scale: number;
  pageIdx: number;
  cards: CardRecord[];
  materialType: MaterialType;
  theme: ThemeDefinition;
  state: RendererState;
};

function getTotalPages(cardCount: number, perPage: number): number {
  return Math.max(1, Math.ceil(cardCount / perPage));
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function setFont(ctx: CanvasRenderingContext2D, size: number, weight?: number) {
  ctx.font = `${weight || 400} ${size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif`;
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, maxW: number, start: number, min: number, weight?: number) {
  let s = start;
  while (s > min) {
    setFont(ctx, s, weight);
    if (ctx.measureText(text).width <= maxW) break;
    s -= 0.4;
  }
  setFont(ctx, s, weight);
  return s;
}

export function clipText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

function drawQR(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, dark: string, light: string) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), quiet = 4; // 静区按 QR 规范取 4 模块
  const m = size / (n + quiet * 2);
  ctx.fillStyle = light;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = dark;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(x + (c + quiet) * m, y + (r + quiet) * m, m, m);
    }
  }
}

function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number, t: ThemeDefinition) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, t.bg);
  g.addColorStop(1, t.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (t.id === 'midnight') {
    ctx.strokeStyle = 'rgba(148,163,184,.10)';
    ctx.lineWidth = 0.12;
    for (let x = 6; x < w; x += 6) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 6; y < h; y += 6) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = t.accent;
    ctx.beginPath(); ctx.arc(w * 0.94, h * 0.1, w * 0.30, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else if (t.id === 'sunset') {
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#fdba74';
    ctx.beginPath(); ctx.arc(w * 0.88, h * 1.02, w * 0.46, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.arc(w * 0.04, h * 0.02, w * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = t.accent;
    ctx.beginPath(); ctx.arc(w * 0.96, h * 0.94, w * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawBadgeFace(ctx: CanvasRenderingContext2D, card: CardRecord, w: number, h: number, t: ThemeDefinition, state: RendererState) {
  const p = w * 0.082;
  ctx.fillStyle = t.accent;
  ctx.fillRect(0, 0, w * 0.016, h);

  const sw = w * 0.16, sh = 1.7, sx = (w - sw) / 2, sy = 2.1;
  ctx.fillStyle = t.slot;
  roundRect(ctx, sx, sy, sw, sh, sh / 2); ctx.fill();
  ctx.strokeStyle = t.border; ctx.lineWidth = 0.2;
  roundRect(ctx, sx, sy, sw, sh, sh / 2); ctx.stroke();

  setFont(ctx, h * 0.065, 600);
  ctx.fillStyle = t.sub;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(clipText(ctx, state.event, w - p * 2 - 22), p, h * 0.203);
  setFont(ctx, h * 0.053, 500);
  ctx.textAlign = 'right';
  ctx.fillText('NO. ' + card.no, w - p, h * 0.203);
  ctx.textAlign = 'left';

  let chip: { w: number; h: number; x: number; y: number } | null = null;
  if (state.showSeat && card.seat) {
    setFont(ctx, h * 0.086, 600);
    const cw = ctx.measureText(card.seat).width + 4.2;
    const ch = h * 0.126;
    chip = { w: cw, h: ch, x: w - p - cw, y: h - p - ch };
  }
  const textMaxW = w - p * 2 - (chip ? chip.w + 3 : 0);

  const nameTop = h * 0.29;
  const ns = fitFont(ctx, card.name, textMaxW, h * 0.217, h * 0.10, 700);
  const nameBase = nameTop + ns * 0.75;
  ctx.fillStyle = t.ink;
  ctx.fillText(card.name, p, nameBase);

  const lineY = nameBase + ns * 0.22;
  ctx.fillStyle = t.accent;
  ctx.fillRect(p, lineY, w * 0.12, 0.8);

  let ty = lineY + h * 0.105;
  if (state.showOrg && card.org) {
    setFont(ctx, h * 0.08, 500);
    ctx.fillStyle = t.sub;
    ctx.fillText(clipText(ctx, card.org, textMaxW), p, ty);
    ty += h * 0.107;
  }
  if (state.showTitle && card.title) {
    setFont(ctx, h * 0.072, 400);
    ctx.fillStyle = t.sub;
    ctx.fillText(clipText(ctx, card.title, textMaxW), p, ty);
  }

  setFont(ctx, h * 0.051, 400);
  ctx.fillStyle = t.sub;
  ctx.globalAlpha = 0.8;
  ctx.fillText(clipText(ctx, state.date, w - p * 2 - (chip ? chip.w + 4 : 0)), p, h - p);
  ctx.globalAlpha = 1;

  if (chip) {
    ctx.fillStyle = t.accent;
    roundRect(ctx, chip.x, chip.y, chip.w, chip.h, chip.h / 2); ctx.fill();
    ctx.fillStyle = t.accentInk;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    setFont(ctx, h * 0.086, 600);
    ctx.fillText(card.seat, chip.x + chip.w / 2, chip.y + chip.h / 2 + 0.2);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
}

function drawSeatFace(ctx: CanvasRenderingContext2D, card: CardRecord, w: number, h: number, t: ThemeDefinition, state: RendererState) {
  const p = w * 0.045;
  ctx.fillStyle = t.accent;
  ctx.fillRect(0, 0, w * 0.009, h);

  setFont(ctx, h * 0.10, 600);
  ctx.fillStyle = t.sub;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(clipText(ctx, state.event, w * 0.55), p, h * 0.28);

  const plateW = (state.showSeat && card.seat) ? w * 0.20 : 0;
  const maxNameW = w - p * 2 - (plateW ? plateW + 10 : 0);
  const ns = fitFont(ctx, card.name, maxNameW, h * 0.34, h * 0.15, 700);
  ctx.fillStyle = t.ink;
  ctx.fillText(card.name, p, h * 0.36 + ns * 0.68);

  if (state.showOrg && card.org) {
    setFont(ctx, h * 0.125, 400);
    ctx.fillStyle = t.sub;
    ctx.fillText(clipText(ctx, card.org, maxNameW), p, h * 0.36 + ns * 0.68 + h * 0.20);
  }

  if (state.showSeat && card.seat) {
    const bw = w * 0.19, bh = h * 0.58;
    const bx = w - p - bw, by = (h - bh) / 2;
    ctx.fillStyle = t.accent;
    roundRect(ctx, bx, by, bw, bh, bh * 0.20); ctx.fill();
    ctx.fillStyle = t.accentInk;
    ctx.textAlign = 'center';
    setFont(ctx, h * 0.085, 500);
    ctx.globalAlpha = 0.75;
    ctx.fillText('座位', bx + bw / 2, by + bh * 0.30);
    ctx.globalAlpha = 1;
    const fs = fitFont(ctx, card.seat, bw * 0.82, h * 0.22, h * 0.11, 700);
    ctx.fillText(card.seat, bx + bw / 2, by + bh * 0.30 + fs * 1.15);
    ctx.textAlign = 'left';
  }
}

function drawSeatCard(ctx: CanvasRenderingContext2D, card: CardRecord, w: number, h: number, t: ThemeDefinition, state: RendererState) {
  backdrop(ctx, w, h, t);
  const fh = h / 2;
  drawSeatFace(ctx, card, w, fh, t, state);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI);
  ctx.translate(-w / 2, -h / 2);
  drawSeatFace(ctx, card, w, fh, t, state);
  ctx.restore();
  ctx.save();
  ctx.setLineDash([2.4, 2.4]);
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 0.22;
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = t.accent;
  ctx.globalAlpha = 0.5;
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(2.4, h / 2 - 1.4); ctx.lineTo(2.4, h / 2 + 1.4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, h / 2); ctx.lineTo(w - 2.4, h / 2 - 1.4); ctx.lineTo(w - 2.4, h / 2 + 1.4); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawPassFace(ctx: CanvasRenderingContext2D, card: CardRecord, w: number, h: number, t: ThemeDefinition, state: RendererState) {
  ctx.fillStyle = t.accent;
  ctx.fillRect(0, 0, w, h * 0.235);
  ctx.fillStyle = t.accentInk;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  setFont(ctx, h * 0.042, 700);
  ctx.fillText(clipText(ctx, state.event, w * 0.84), w / 2, h * 0.095);
  setFont(ctx, h * 0.026, 500);
  ctx.globalAlpha = 0.78;
  ctx.fillText(clipText(ctx, state.sub || state.date, w * 0.84), w / 2, h * 0.155);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';

  fitFont(ctx, card.name, w * 0.84, h * 0.105, h * 0.055, 700);
  ctx.fillStyle = t.ink;
  ctx.textAlign = 'center';
  ctx.fillText(card.name, w / 2, h * 0.38);
  ctx.textAlign = 'left';

  let ty = h * 0.455;
  if (state.showOrg && card.org) {
    setFont(ctx, h * 0.036, 500);
    ctx.fillStyle = t.sub;
    ctx.textAlign = 'center';
    ctx.fillText(clipText(ctx, card.org, w * 0.84), w / 2, ty);
    ctx.textAlign = 'left';
    ty += h * 0.052;
  }
  if (state.showTitle && card.title) {
    setFont(ctx, h * 0.030, 400);
    ctx.fillStyle = t.sub;
    ctx.textAlign = 'center';
    ctx.fillText(card.title, w / 2, ty);
    ctx.textAlign = 'left';
  }

  if (state.showQR) {
    const qs = w * 0.36;
    const qx = (w - qs) / 2, qy = h * 0.60;
    // 签到链接与 M3 legacy 完全一致（SaaS 化时换真实域名）
    drawQR(ctx, 'https://wuliao.example.com/checkin?no=' + card.no + '&name=' + encodeURIComponent(card.name), qx, qy, qs, t.ink, t.qrLight);
    setFont(ctx, h * 0.024, 400);
    ctx.fillStyle = t.sub;
    ctx.textAlign = 'center';
    ctx.fillText('扫码签到', w / 2, qy + qs + h * 0.035);
    ctx.textAlign = 'left';
  }

  setFont(ctx, h * 0.026, 500);
  ctx.fillStyle = t.sub;
  ctx.textAlign = 'center';
  ctx.fillText(state.date + '   ·   NO. ' + card.no, w / 2, h - h * 0.045);
  ctx.textAlign = 'left';
}

export function drawCard(ctx: CanvasRenderingContext2D, card: CardRecord, x: number, y: number, w: number, h: number, t: ThemeDefinition, state: RendererState) {
  ctx.save();
  ctx.translate(x, y);
  roundRect(ctx, 0, 0, w, h, 2.4);
  ctx.save();
  ctx.clip();
  if (state.type === 'seat') drawSeatCard(ctx, card, w, h, t, state);
  else if (state.type === 'pass') { backdrop(ctx, w, h, t); drawPassFace(ctx, card, w, h, t, state); }
  else {
    backdrop(ctx, w, h, t);
    drawBadgeFace(ctx, card, w, h, t, state);
  }
  ctx.restore();
  roundRect(ctx, 0, 0, w, h, 2.4);
  ctx.strokeStyle = t.border;
  ctx.lineWidth = 0.24;
  ctx.stroke();
  ctx.restore();
}

function cropMarks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const o = 0.9, len = 1.4;
  ctx.strokeStyle = '#c3ccda';
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  const pts = [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]];
  pts.forEach(([cx, cy, dx, dy]) => {
    ctx.moveTo(cx + dx * o, cy + dy * o);
    ctx.lineTo(cx + dx * (o + len), cy + dy * o);
    ctx.moveTo(cx + dx * o, cy + dy * o);
    ctx.lineTo(cx + dx * o, cy + dy * (o + len));
  });
  ctx.stroke();
}

export function paintSheet({ ctx, scale, pageIdx, cards, materialType, theme, state }: RenderSheetArgs) {
  const cv = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_SIZE.w, A4_SIZE.h);

  const layout = computeLayoutForType(materialType);
  const pages = getTotalPages(cards.length, layout.perPage);
  const safePageIdx = Math.max(0, Math.min(pageIdx, pages - 1));
  const start = safePageIdx * layout.perPage;
  const visibleCards = cards.slice(start, start + layout.perPage);

  if (!visibleCards.length) {
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    setFont(ctx, 4.6, 500);
    ctx.fillText('在左侧粘贴名单，或点击「载入示例名单」', A4_SIZE.w / 2, A4_SIZE.h / 2 - 3);
    setFont(ctx, 3.1, 400);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('每行一位参会人：姓名, 单位, 职位, 座位', A4_SIZE.w / 2, A4_SIZE.h / 2 + 5);
    ctx.textAlign = 'left';
    return;
  }

  visibleCards.forEach((card, i) => {
    const c = i % layout.cols;
    const r = Math.floor(i / layout.cols);
    const x = layout.startX + c * (layout.spec.w + layout.gap);
    const y = layout.startY + r * (layout.spec.h + layout.gap);
    drawCard(ctx, card, x, y, layout.spec.w, layout.spec.h, theme, state);
    cropMarks(ctx, x, y, layout.spec.w, layout.spec.h);
  });

  setFont(ctx, 2.6, 400);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.fillText(clipText(ctx, `${state.event} · ${layout.spec.name} · 第 ${safePageIdx + 1} / ${pages} 页`, 128), layout.margin, A4_SIZE.h - 5.2);
  ctx.textAlign = 'right';
  ctx.fillText(`${layout.spec.w} × ${layout.spec.h} mm · ${layout.spec.paper}`, A4_SIZE.w - layout.margin, A4_SIZE.h - 5.2);
  ctx.textAlign = 'left';
}

export function renderSheetToCanvas(args: Omit<RenderSheetArgs, 'ctx'>) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(A4_SIZE.w * args.scale);
  cv.height = Math.round(A4_SIZE.h * args.scale);
  const ctx = cv.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }
  paintSheet({ ...args, ctx });
  return cv;
}
