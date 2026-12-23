import { expect, test, type Locator, type Page } from '@playwright/test';

const credentials = {
  email: process.env.PLAYWRIGHT_LOGIN_EMAIL,
  password: process.env.PLAYWRIGHT_LOGIN_PASSWORD,
};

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
    test.skip(!credentials.email || !credentials.password, '缺少 PLAYWRIGHT_LOGIN_EMAIL / PLAYWRIGHT_LOGIN_PASSWORD');
    await login(page, credentials.email!, credentials.password!);
    await page.goto('/studio', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: '物料工坊 Studio' })).toBeVisible({ timeout: 30000 });
    await page.evaluate(() => window.scrollTo(0, 0));
  });

  for (const scenario of scenarios) {
    test(`${scenario.type} / ${scenario.theme}`, async ({ page }) => {
      const acceptAll = page.getByRole('button', { name: 'Accept all' });
      const consent = await page.context().cookies();
      if (!consent.some(cookie => cookie.name === 'cc_cookie')) {
        await acceptAll.click();
      }
      await expect(acceptAll).toBeHidden();
      const frame = await getLegacyFrame(page);

      await applyDeterministicRuntime(page, frame);
      // 等待 SaaS 壳恢复最近草稿，避免其晚到覆盖下方注入的确定草稿
      await expect(page.getByText('已恢复最近草稿')).toBeVisible({ timeout: 5000 }).catch(() => {});
      await loadDeterministicDraft(frame, scenario.type, scenario.theme);
      await frame.locator('body').evaluate(() => window.scrollTo(0, 0));
      await frame.locator('#sheet').scrollIntoViewIfNeeded();
      await waitForStableCanvas(frame.locator('#sheet'));

      await expect(frame.locator('#sheet')).toHaveScreenshot(scenario.file);
    });
  }
});

async function loadDeterministicDraft(
  frame: FrameLocatorLike,
  type: (typeof scenarios)[number]['type'],
  theme: (typeof scenarios)[number]['theme']
) {
  // 注意：locator.evaluate 回调第一参数是 DOM 元素，传参对象在第二参数
  // （M2 起误用 ({ type, theme }) => 解构 body 元素导致注入从未生效，
  //  基线长期录的是同一状态；M5 修复并重录，详见 progress.md）
  await frame.locator('body').evaluate(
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

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');

  const acceptAll = page.getByRole('button', { name: 'Accept all' });
  if (await acceptAll.isVisible().catch(() => false)) {
    await acceptAll.click();
  }

  const emailInput = page.locator('input[type="email"], input[name="email"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 30000 });
  await emailInput.fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /log in/i }).click();
  await page.waitForURL('**/studio', { timeout: 30000 });
}

async function getLegacyFrame(page: Page) {
  const iframe = page.frameLocator('iframe[title="物料工坊 legacy studio"]');
  await expect(page.locator('iframe[title="物料工坊 legacy studio"]')).toBeVisible();
  await expect(iframe.locator('#sheet')).toBeVisible();
  return iframe;
}

async function applyDeterministicRuntime(page: Page, frame: FrameLocatorLike) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
    `,
  });

  await frame.locator('body').evaluate(() => {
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

type FrameLocatorLike = ReturnType<Page['frameLocator']>;
