import { expect, test, type Page } from '@playwright/test';

const credentials = {
  email: process.env.PLAYWRIGHT_LOGIN_EMAIL,
  password: process.env.PLAYWRIGHT_LOGIN_PASSWORD,
};

test.describe('legacy bridge exposure', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!credentials.email || !credentials.password, '缺少 PLAYWRIGHT_LOGIN_EMAIL / PLAYWRIGHT_LOGIN_PASSWORD');
    await login(page, credentials.email!, credentials.password!);
    await page.goto('/studio', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: '物料工坊 Studio' })).toBeVisible({ timeout: 30000 });
  });

  test('exposes parse layout and renderer bridge from legacy iframe', async ({ page }) => {
    const result = await page.evaluate(async () => {
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title="物料工坊 legacy studio"]');
      if (!frame) {
        return { ok: false, reason: 'missing-iframe' };
      }

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('legacy bridge timeout')), 15000);
        const poll = () => {
          const bridge = (frame.contentWindow as Window & { __WULIAO_STUDIO__?: any })?.__WULIAO_STUDIO__;
          if (bridge) {
            window.clearTimeout(timeout);
            resolve();
            return;
          }
          window.setTimeout(poll, 50);
        };
        poll();
      });

      const bridge = (frame.contentWindow as Window & { __WULIAO_STUDIO__?: any }).__WULIAO_STUDIO__;
      const parsed = bridge.parseList(bridge.SAMPLE);
      const layout = bridge.computeLayout();
      const render = bridge.renderSheetCanvas(0, 1);

      return {
        ok: true,
        cardCount: parsed.cards.length,
        fields: parsed.fields,
        perPage: layout.perPage,
        canvasWidth: render.width,
        canvasHeight: render.height,
      };
    });

    expect(result.ok).toBe(true);
    expect(result.cardCount).toBeGreaterThan(0);
    expect(result.fields).toEqual(expect.arrayContaining(['姓名']));
    expect(result.perPage).toBeGreaterThan(0);
    expect(result.canvasWidth).toBeGreaterThan(0);
    expect(result.canvasHeight).toBeGreaterThan(0);
  });
});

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
