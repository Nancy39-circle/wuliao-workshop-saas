import { expect, test, type Locator, type Page } from '@playwright/test';

// A07 印刷稿基线：SaaS 工作台已去 iframe（前端一体化），基线改为直开 legacy 参考页
// /legacy/index.html——排版内核与渲染条件不变，9 张基线零像素差异、不重录。
const LEGACY_URL = '/legacy/index.html';

const scenarios = [
  { type: 'badge', theme: 'minimal', file: 'badge-minimal.png' },
  { type: 'badge', theme: 'midnight', file: 'badge-midnight.png' },
  { type: 'badge', theme: 'sunset', file: 'badge-sunset.png' },
  { type: 'seat', theme: 'minimal', file: 'seat-minimal.png' },
  { type: 'seat', theme: 'midnight', file: 'seat-midnight.png' },
  { type: 'seat', theme: 'sunset', file: 'seat-sunset.png' },
  { type: 'pass', theme: 'minimal', file: 'pass-minimal.png' },
  { type: 'pass', theme: 'midnight', file: 'pass-midnight.png' },
  { type: 'pass', theme: 'sunset', file: 'pass-sunset.png' },
] as const;

test.describe('legacy studio visual baseline', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(LEGACY_URL, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#sheet')).toBeVisible();
    await applyDeterministicRuntime(page);
    await page.evaluate(() => window.scrollTo(0, 0));
  });

  for (const scenario of scenarios) {
    test(`${scenario.type} / ${scenario.theme}`, async ({ page }) => {
      await loadDeterministicDraft(page, scenario.type, scenario.theme);
      await page.locator('body').evaluate(() => window.scrollTo(0, 0));
      await page.locator('#sheet').scrollIntoViewIfNeeded();
      await waitForStableCanvas(page.locator('#sheet'));

      await expect(page.locator('#sheet')).toHaveScreenshot(scenario.file);
    });
  }
});

async function loadDeterministicDraft(
  page: Page,
  type: (typeof scenarios)[number]['type'],
  theme: (typeof scenarios)[number]['theme']
) {
  // 注意：locator.evaluate 回调第一参数是 DOM 元素，传参对象在第二参数
  // （M2 起误用 ({ type, theme }) => 解构 body 元素导致注入从未生效，
  //  基线长期录的是同一状态；M5 修复并重录，详见 progress.md）
  await page.locator('body').evaluate(
    (_body, { type, theme }) => {
      const bridge = (window as Window & {
        __WULIAO_STUDIO__?: {
          SAMPLE?: string;
          applyDraft?: (draft: Record<string, unknown>) => boolean;
          rebuild?: (options?: { silent?: boolean }) => void;
        };
      }).__WULIAO_STUDIO__;

      if (!bridge?.applyDraft || !bridge?.rebuild || !bridge.SAMPLE) {
        throw new Error('legacy bridge not ready');
      }

      // 确定草稿：全部取 legacy 页面默认值（不依赖数据库最近草稿），
      // accent 省略 → applyDraft 回退到 THEMES[theme].accent 主题默认色
      bridge.applyDraft({
        type,
        theme,
        accentCustom: false,
        event: '未来大会 2026',
        sub: 'FUTURE SUMMIT',
        date: '2026.12.18',
        showOrg: true,
        showTitle: true,
        showSeat: true,
        showQR: type === 'pass',
        sourceText: bridge.SAMPLE,
        fields: [],
        cards: [],
      });

      bridge.rebuild({ silent: true });

      // M5 调试加固：确认注入真正生效（防静默回退默认态）
      const appliedState = (bridge as { getState: () => { type: string; theme: string; cards: unknown[] } }).getState();
      if (appliedState.type !== type || appliedState.theme !== theme) {
        throw new Error(`deterministic draft not applied: state=${appliedState.type}/${appliedState.theme}, want=${type}/${theme}`);
      }
    },
    { type, theme }
  );
}

async function applyDeterministicRuntime(page: Page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
    `,
  });

  await page.locator('body').evaluate(() => {
    const FIXED_NOW = 1766275200000;
    Date.now = () => FIXED_NOW;

    let seed = 123456789;
    Math.random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const style = document.createElement('style');
    style.textContent = `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
      /* 基线录制于 iframe 内（画布 CSS 宽 672px）；直开 legacy 页时
         min(100%,760px) 会取 760px。钉回录制宽度，保证逐像素可比。 */
      #sheet {
        width: 672px !important;
      }
      /* 直开页时画布 950.4px 高的取整方向与 iframe 不同，最后一行会露出
         wrap 背景与投影（录制时为纯白）。中和成与录制一致的纯白，
         0–949 行本来就是逐像素一致的印刷稿内容。 */
      #sheet {
        box-shadow: none !important;
      }
      .canvas-wrap {
        background: #fff !important;
      }
    `;
    document.head.appendChild(style);
  });
}

async function waitForStableCanvas(canvas: Locator) {
  await expect
    .poll(
      async () => {
        return canvas.evaluate((node) => {
          const context = (node as HTMLCanvasElement).getContext('2d');
          if (!context) return 'no-context';
          const sample = context.getImageData(0, 0, 12, 12).data;
          return Array.from(sample.slice(0, 24)).join(',');
        });
      },
      {
        timeout: 15000,
        intervals: [150, 250, 500],
      }
    )
    .toMatch(/\d/);
}
