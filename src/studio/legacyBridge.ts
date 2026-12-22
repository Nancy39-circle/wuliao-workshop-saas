export type MaterialType = 'badge' | 'seat' | 'pass';

export type CardRecord = {
  name: string;
  org: string;
  title: string;
  seat: string;
  no: string;
};

export type StudioDraftData = {
  type: MaterialType;
  theme: string;
  accent: string;
  accentCustom: boolean;
  event: string;
  sub: string;
  date: string;
  showOrg: boolean;
  showTitle: boolean;
  showSeat: boolean;
  showQR: boolean;
  sourceText: string;
  fields: string[];
  cards: CardRecord[];
};

export type ParseListResult = {
  cards: CardRecord[];
  fields: string[];
  warn: string;
};

export type LayoutSpec = {
  name: string;
  w: number;
  h: number;
  paper: string;
  finish: string;
  note: string;
  layout: {
    margin: number;
    gap: number;
    footer: number;
  };
};

export type LayoutResult = {
  spec: LayoutSpec;
  margin: number;
  gap: number;
  cols: number;
  rows: number;
  perPage: number;
  startX: number;
  startY: number;
};

export type ThemeDefinition = {
  id: string;
  name: string;
  bg: string;
  bg2: string;
  ink: string;
  sub: string;
  accent: string;
  accentInk: string;
  border: string;
  slot: string;
  qrLight: string;
  swatch: string;
  swatchInk: string;
};

export type LegacyStudioBridge = {
  SAMPLE: string;
  THEMES: Record<string, ThemeDefinition>;
  TYPES: Record<MaterialType, LayoutSpec>;
  getState: () => StudioDraftData;
  parseList: (text: string) => ParseListResult;
  computeLayout: () => LayoutResult;
  computeLayoutForType: (type: MaterialType) => LayoutResult;
  renderSheetCanvas: (pageIdx: number, scale: number) => HTMLCanvasElement;
  renderSpecCanvas: (pageIdx?: number, scale?: number) => HTMLCanvasElement;
  applyDraft: (draft: StudioDraftData) => boolean;
  rebuild: (options?: { silent?: boolean }) => void;
  renderAll: () => void;
};

export function getLegacyStudioBridge(targetWindow: Window): LegacyStudioBridge | null {
  return ((targetWindow as Window & { __WULIAO_STUDIO__?: LegacyStudioBridge }).__WULIAO_STUDIO__ ?? null);
}
