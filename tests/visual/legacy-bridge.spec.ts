import { readFile } from 'node:fs/promises';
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

  test('production image loads the sample and downloads a three-page A4 PDF', async ({ page }) => {
    test.skip(!process.env.PLAYWRIGHT_PRODUCTION_IMAGE, '仅对已启动的生产镜像执行');
    const acceptAll = page.getByRole('button', { name: 'Accept all' });
    const scriptErrors: string[] = [];
    page.on('pageerror', error => scriptErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /MIME type/.test(message.text())) {
        scriptErrors.push(message.text());
      }
    });
    await page.reload();
    if (await acceptAll.isVisible()) await acceptAll.click();
    await expect(page.getByText('已恢复最近草稿')).toBeVisible();
    const frame = page.frameLocator('iframe[title="物料工坊 legacy studio"]');
    await expect(frame.locator('#statPeople')).toHaveText('18 人');
    const draftSaved = () => page.waitForResponse(response => response.ok() && response.url().endsWith('/operations/upsert-my-studio-draft'));
    await Promise.all([
      draftSaved(),
      frame.locator('#listInput').fill('姓名,单位,职位,座位\n测试嘉宾,参会单位,来宾,A1'),
    ]);
    await expect(frame.locator('#statPeople')).toHaveText('1 人');
    await Promise.all([draftSaved(), frame.locator('#sampleBtn').click()]);
    await expect(frame.locator('#statPeople')).toHaveText('18 人');

    const submitted = page.waitForResponse(response => response.url().endsWith('/operations/request-export'));
    await page.getByRole('button', { name: '服务端导出 PDF' }).click();
    const response = await submitted;
    expect(response.ok()).toBe(true);
    const { json: { id } } = await response.json();
    const button = page.locator(`button[data-download-job="${id}"]`);
    await expect(button).toBeVisible({ timeout: 120_000 });
    const download = page.waitForEvent('download');
    await button.click();
    const bytes = await readFile((await (await download).path())!);
    expect(bytes.subarray(0, 4).toString()).toBe('%PDF');
    const pdf = bytes.toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(3);
    const boxes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
    expect(boxes).toHaveLength(3);
    for (const [, width, height] of boxes) {
      expect(Math.abs(Number(width) - 595.28)).toBeLessThan(2);
      expect(Math.abs(Number(height) - 841.89)).toBeLessThan(2);
    }
    expect(scriptErrors).toEqual([]);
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
