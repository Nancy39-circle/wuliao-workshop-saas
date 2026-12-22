import type { LayoutResult, LayoutSpec, MaterialType } from './legacyBridge';

export const A4_SIZE = { w: 210, h: 297 } as const;

export const MATERIAL_TYPES: Record<MaterialType, LayoutSpec> = {
  badge: {
    name: '胸牌',
    w: 90,
    h: 60,
    note: '90 × 60 mm · 横版 · 顶部挂绳孔',
    paper: '300g 白卡纸',
    finish: '四色印刷 + 顶部打孔（可选覆哑膜）',
    layout: { margin: 8, gap: 5, footer: 10 },
  },
  seat: {
    name: '座位卡',
    w: 180,
    h: 80,
    note: '180 × 80 mm · 对折 · 双面可视',
    paper: '300g 铜版纸',
    finish: '双面四色 + 中间压折线（成品 180 × 40 mm）',
    layout: { margin: 8, gap: 5, footer: 10 },
  },
  pass: {
    name: '嘉宾证',
    w: 90,
    h: 130,
    note: '90 × 130 mm · 竖版 · 含签到码',
    paper: '320g 白卡纸',
    finish: '四色印刷 + 覆哑膜 + 圆角 R4',
    layout: { margin: 8, gap: 5, footer: 10 },
  },
};

export function computeLayoutForType(type: MaterialType, materialTypes = MATERIAL_TYPES): LayoutResult {
  const spec = materialTypes[type];
  const { margin, gap, footer } = spec.layout;
  const cols = Math.max(1, Math.floor((A4_SIZE.w - margin * 2 + gap) / (spec.w + gap)));
  const rows = Math.max(1, Math.floor((A4_SIZE.h - margin * 2 - footer + gap) / (spec.h + gap)));
  const perPage = cols * rows;
  const areaW = cols * spec.w + (cols - 1) * gap;
  const areaH = rows * spec.h + (rows - 1) * gap;
  const areaTop = margin + 1;
  const areaBottom = A4_SIZE.h - margin - footer;
  const startX = (A4_SIZE.w - areaW) / 2;
  const startY = areaTop + Math.max(0, (areaBottom - areaTop - areaH) / 2);
  return { spec, margin, gap, cols, rows, perPage, startX, startY };
}

export function getTotalPages(cardCount: number, perPage: number): number {
  return Math.max(1, Math.ceil(cardCount / perPage));
}
