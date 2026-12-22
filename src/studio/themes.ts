import type { StudioDraftData, ThemeDefinition } from './legacyBridge';

// 与 public/legacy/index.html 内联 THEMES 保持一致（M5：服务端导出渲染页复用，legacy 不动）
// 若此处与 legacy 出现漂移，以视觉基线（tests/visual）为准回补
export const THEMES: Record<string, ThemeDefinition> = {
  minimal: { id: 'minimal', name: '极简白', bg: '#ffffff', bg2: '#f4f7fb', ink: '#0f172a', sub: '#64748b', accent: '#4f46e5', accentInk: '#ffffff', border: 'rgba(15,23,42,.14)', slot: '#e6ebf2', qrLight: '#ffffff', swatch: 'linear-gradient(150deg,#ffffff,#eef2f7)', swatchInk: '#4f46e5' },
  midnight: { id: 'midnight', name: '午夜蓝', bg: '#0b1220', bg2: '#17233c', ink: '#f8fafc', sub: '#9fb0c8', accent: '#38bdf8', accentInk: '#04121f', border: 'rgba(255,255,255,.16)', slot: 'rgba(255,255,255,.18)', qrLight: '#0f1a2c', swatch: 'linear-gradient(150deg,#132038,#0b1220)', swatchInk: '#38bdf8' },
  sunset: { id: 'sunset', name: '暖霞橙', bg: '#fff8f1', bg2: '#ffe7d1', ink: '#401a05', sub: '#a75a2c', accent: '#ea580c', accentInk: '#ffffff', border: 'rgba(120,53,15,.16)', slot: '#f3dcc7', qrLight: '#fff8f1', swatch: 'linear-gradient(150deg,#fff3e4,#ffd7b0)', swatchInk: '#ea580c' },
};

// 与 legacy theme() 逻辑一致：主题缺失回退 minimal，草稿 accent 覆盖主题默认色
export function getThemeForDraft(draft: StudioDraftData): ThemeDefinition {
  const t = THEMES[draft.theme] || THEMES.minimal;
  return { ...t, accent: draft.accent || t.accent };
}
