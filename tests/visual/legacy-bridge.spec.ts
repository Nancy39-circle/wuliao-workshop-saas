import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const credentials = {
  email: process.env.PLAYWRIGHT_LOGIN_EMAIL,
  password: process.env.PLAYWRIGHT_LOGIN_PASSWORD,
};

test.describe('native studio and legacy kernel bridge', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!credentials.email || !credentials.password, '缺少 PLAYWRIGHT_LOGIN_EMAIL / PLAYWRIGHT_LOGIN_PASSWORD');
  });

  test('production image loads the sample and downloads a three-page A4 PDF', async ({ page }) => {
    test.skip(!process.env.PLAYWRIGHT_PRODUCTION_IMAGE, '仅对已启动的生产镜像执行');
    const scriptErrors: string[] = [];
    page.on('pageerror', error => scriptErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && /MIME type/.test(message.text())) {
        scriptErrors.push(message.text());
      }
    });

    await login(page, credentials.email!, credentials.password!);
    await expect(page.getByLabel('参会人名单')).toBeVisible({ timeout: 30000 });
    const pager = page.getByRole('group', { name: '预览翻页' });
    const list = page.getByLabel('参会人名单');

    // 18 人示例 → 3 页；替换为 1 人 → 1 页；再载入示例恢复 3 页
    await page.getByRole('button', { name: '载入示例名单' }).click();
    await expect(pager).toContainText('1 / 3');
    await list.fill('姓名,单位,职位,座位\n测试嘉宾,参会单位,来宾,A1');
    await expect(pager).toContainText('1 / 1');
    await page.getByRole('button', { name: '载入示例名单' }).click();
    await expect(pager).toContainText('1 / 3');

    // 立即导出：先保存当前草稿，再入队（导出按钮承担保存确认）
    const submitted = page.waitForResponse(response => response.url().endsWith('/operations/request-export'));
    await page.getByRole('button', { name: '导出 PDF', exact: true }).click();
    const response = await submitted;
    expect(response.ok()).toBe(true);
    const { json: { id } } = await response.json();

    await page.getByRole('link', { name: '查看导出历史' }).click();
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

  test('exposes parse layout and renderer bridge from the legacy reference page', async ({ page }) => {
    // 前端一体化后工作台不再嵌 iframe；legacy 参考页（/legacy/index.html）
    // 仍是排版内核与客户端出图的对照实现，bridge 继续可供校验。
    await page.goto('/legacy/index.html', { waitUntil: 'domcontentloaded' });
    const result = await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('legacy bridge timeout')), 15000);
        const poll = () => {
          const bridge = (window as Window & { __WULIAO_STUDIO__?: any }).__WULIAO_STUDIO__;
          if (bridge) {
            window.clearTimeout(timeout);
            resolve();
            return;
          }
          window.setTimeout(poll, 50);
        };
        poll();
      });

      const bridge = (window as Window & { __WULIAO_STUDIO__?: any }).__WULIAO_STUDIO__;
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
  const necessary = page.getByRole('button', { name: '仅接受必要项' });
  if (await necessary.isVisible().catch(() => false)) {
    await necessary.click();
  }
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('**/studio', { timeout: 30000 });
}
