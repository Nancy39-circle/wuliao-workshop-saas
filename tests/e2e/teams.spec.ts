// M6 双账号交叉越权验证（M6 验收核心）：
// 1. owner 邀请 viewer → viewer 在 /studio 与 /studio/exports 的导出入口被禁用并提示只读
// 2. 团队隔离：A 团队的导出产物，非成员（C）下载返回 404，viewer（B）可正常下载
// 3. 席位配额：Free 档 3 席位满后第 4 人被拒并给出升级文案
// 4. 非 owner 在 /team 无管理入口（无添加表单/移除按钮）
// 账号全部经 /signup UI 注册（username 自动取 email），团队由首次进入触发懒建。
// 邮箱验证兜底：playwright webServer 带 SKIP_EMAIL_VERIFICATION_IN_DEV=true 起时注册即登录；
// 若复用的 dev server 未带该 env，则经 DB 解锁 isEmailVerified 后改走 login（不赌环境）。
import { execSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const RUN = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const PASSWORD = 'M6Teams!2026';

const accounts = {
  a: { email: `m6-a-${RUN}@test.local`, password: PASSWORD },
  b: { email: `m6-b-${RUN}@test.local`, password: PASSWORD },
  c: { email: `m6-c-${RUN}@test.local`, password: PASSWORD },
  d: { email: `m6-d-${RUN}@test.local`, password: PASSWORD },
};

async function acceptCookies(page: Page) {
  const acceptAll = page.getByRole('button', { name: 'Accept all' });
  if (await acceptAll.isVisible().catch(() => false)) {
    await acceptAll.click();
  }
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await acceptCookies(page);
  const emailInput = page.locator('input[type="email"], input[name="email"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 30000 });
  await emailInput.fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  await page.getByRole('button', { name: /log in/i }).click();
  await page.waitForURL('**/studio', { timeout: 30000 });
}

// 邮箱验证兜底：优先使用显式配置的本机测试库，否则使用 Wasp 开发容器。
async function forceEmailVerified(email: string) {
  const databaseUrl = process.env.PLAYWRIGHT_DATABASE_URL;
  if (databaseUrl) {
    const url = new URL(databaseUrl);
    if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1') {
      throw new Error('PLAYWRIGHT_DATABASE_URL 必须指向本机 PostgreSQL 测试库');
    }
    const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
    try {
      const updated = await prisma.$executeRaw`
        UPDATE "AuthIdentity"
        SET "providerData" = jsonb_set("providerData"::jsonb, '{isEmailVerified}', 'true'::jsonb)::text
        WHERE "providerName" = 'email' AND "providerUserId" = ${email}
      `;
      expect(updated, '只更新本次注册的测试账号').toBe(1);
    } finally {
      await prisma.$disconnect();
    }
    return;
  }

  const container = execSync(
    "docker ps --format '{{.Names}}' | grep '^wasp-dev-db' | head -1",
  )
    .toString()
    .trim();
  if (!container) {
    throw new Error('未找到 wasp dev 数据库容器');
  }
  const dbUser = execSync(
    `docker exec ${container} sh -c 'printf %s "$POSTGRES_USER"'`,
  ).toString();
  const dbName = execSync(
    `docker exec ${container} sh -c 'printf %s "$POSTGRES_DB"'`,
  ).toString();
  execSync(`docker exec -i ${container} psql -U ${dbUser} -d ${dbName}`, {
    input: `UPDATE "AuthIdentity" SET "providerData" = jsonb_set("providerData"::jsonb, '{isEmailVerified}', 'true'::jsonb)::text WHERE "providerUserId" = '${email}' AND "providerName" = 'email';`,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

async function signup(page: Page, email: string, password: string) {
  await page.goto('/signup');
  await acceptCookies(page);
  const emailInput = page.locator('input[type="email"], input[name="email"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 30000 });
  await emailInput.fill(email);
  await page.locator('input[type="password"]').first().fill(password);

  // 两种环境：带 SKIP env 的 server 注册即登录；否则卡邮箱验证（DB 解锁后走 login）。
  // 另有 server 未就绪时的 network error，带重试。
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.getByRole('button', { name: /sign up/i }).click();
    const navigated = await page
      .waitForURL('**/studio', { timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    if (navigated) {
      await expect(
        page.getByRole('heading', { name: '物料工坊 Studio' }),
      ).toBeVisible({ timeout: 30000 });
      return;
    }

    const needsVerification = await page
      .getByText(/signed up successfully/i)
      .isVisible()
      .catch(() => false);
    if (needsVerification) {
      await forceEmailVerified(email);
      await login(page, email, password);
      return;
    }

    // server 可能尚未就绪（network error 提示），重试提交
    await page
      .getByText('Request failed due to a network error')
      .waitFor({ state: 'visible', timeout: 2000 })
      .catch(() => {});
  }
  throw new Error(`signup failed for ${email}`);
}

// A 团队名 = A 注册 email + “ 的团队”（ensureDefaultTeam 命名规则：username 取完整 email）
function aTeamName(): string {
  return `${accounts.a.email} 的团队`;
}

// 往 iframe 里的 legacy 工具注入一份名单草稿并等待自动保存（debounce 800ms）
async function seedDraftInStudio(page: Page) {
  const frame = page.frameLocator('iframe[title="物料工坊 legacy studio"]');
  await expect(frame.locator('#sheet')).toBeVisible({ timeout: 30000 });
  // 注意：evaluate 回调运行在浏览器里，闭包变量不可见——RUN 必须经第二参数传入
  await frame.locator('body').evaluate((runTag: string) => {
    const bridge = (window as Window & {
      __WULIAO_STUDIO__?: {
        SAMPLE?: string;
        applyDraft?: (draft: Record<string, unknown>) => boolean;
        rebuild?: (options?: { silent?: boolean }) => void;
      };
    }).__WULIAO_STUDIO__;
    if (!bridge?.applyDraft || !bridge.rebuild || !bridge.SAMPLE) {
      throw new Error('legacy bridge not ready');
    }
    bridge.applyDraft({
      type: 'badge',
      theme: 'minimal',
      accentCustom: false,
      event: `M6 验收活动 ${runTag}`,
      sub: 'M6 ACCEPTANCE',
      date: '2026.12.23',
      showOrg: true,
      showTitle: true,
      showSeat: true,
      showQR: false,
      sourceText: bridge.SAMPLE,
      fields: [],
      cards: [],
    });
    // 非 silent rebuild：触发 legacy-draft-changed → SaaS 壳 debounce 保存草稿
    // （视觉测试用 silent 是为了不落库；这里要真实保存才能导出）
    bridge.rebuild();
  }, RUN);
  // 等待 SaaS 壳 debounce 保存（800ms）+ 网络
  await page.waitForTimeout(2500);
}

test.describe.configure({ mode: 'serial' });

test.describe('M6 多租户双账号交叉验证', () => {
  test('owner 邀请 viewer，viewer 导出入口被禁用且提示只读', { timeout: 180000 }, async ({ browser }) => {
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();

    // 注册 A、B（各自懒建默认团队）
    await signup(pageA, accounts.a.email, accounts.a.password);
    await signup(pageB, accounts.b.email, accounts.b.password);

    // A 在 /team 把 B 加为只读成员
    await pageA.goto('/team');
    await pageA.getByLabel('添加成员（对方需已注册）').fill(accounts.b.email);
    await pageA.getByRole('button', { name: '添加', exact: true }).click();
    await expect(pageA.getByText(accounts.b.email)).toBeVisible({ timeout: 15000 });

    // B 刷新后团队列表出现 A 团队；切到 A 团队
    await pageB.goto('/team');
    const teamSwitchButton = pageB.getByRole('button', { name: aTeamName(), exact: true });
    await expect(teamSwitchButton).toBeVisible({ timeout: 30000 });
    await teamSwitchButton.click();

    // B 以 viewer 身份回到 /studio：只读提示 + 导出按钮禁用
    await pageB.goto('/studio');
    await expect(pageB.getByText('你是该团队的只读成员', { exact: false })).toBeVisible({ timeout: 30000 });
    await expect(pageB.getByRole('button', { name: /服务端导出 PNG/ })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: /服务端导出 PDF/ })).toBeDisabled();

    // 导出历史页同样禁用导出与提示
    await pageB.goto('/studio/exports');
    await expect(pageB.getByText('你是该团队的只读成员，不能发起导出或重试。')).toBeVisible({ timeout: 30000 });
    await expect(pageB.getByRole('button', { name: /导出当前草稿 PNG/ })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: /导出当前草稿 PDF/ })).toBeDisabled();

    // D23：iframe 内 legacy 客户端导出同样对 viewer 禁用（防绕过服务端导出配额）
    await pageB.goto('/studio');
    const frameB = pageB.frameLocator('iframe[title="物料工坊 legacy studio"]');
    await expect(frameB.locator('#printBtn')).toBeDisabled({ timeout: 30000 });
    await expect(frameB.locator('#pngBtn')).toBeDisabled();
    await expect(frameB.locator('#allBtn')).toBeDisabled();

    await ctxA.close();
    await ctxB.close();
  });

  test('团队隔离：A 团队产物 viewer 可下载、非成员 404', { timeout: 240000 }, async ({ browser }) => {
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();

    // A 登录，注入草稿并导出 PDF，等任务完成拿到任务 id
    await login(pageA, accounts.a.email, accounts.a.password);
    await seedDraftInStudio(pageA);
    // owner 视角：legacy 客户端导出按钮应可用（D23 只禁 viewer）
    const frameA = pageA.frameLocator('iframe[title="物料工坊 legacy studio"]');
    await expect(frameA.locator('#printBtn')).toBeEnabled({ timeout: 30000 });
    await pageA.getByRole('button', { name: /服务端导出 PDF/ }).click();
    await pageA.waitForURL('**/studio/exports', { timeout: 30000 });

    const downloadButton = pageA.locator('button[data-download-job]').first();
    await expect(downloadButton).toBeVisible({ timeout: 120000 });
    const jobId = await downloadButton.getAttribute('data-download-job');
    expect(jobId).toBeTruthy();
    const downloadPath = `/api/exports/${jobId}/download`;

    // 下载 API 认证走 Bearer（非 cookie），从 localStorage 取 sessionId 直连 API server 验证归属
    async function fetchWithSession(page: Page): Promise<number> {
      const sessionId = await page.evaluate(() => {
        const raw = window.localStorage.getItem('wasp:sessionId');
        return raw ? (JSON.parse(raw) as string) : null;
      });
      const apiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? 3001);
      expect(Number.isInteger(apiPort) && apiPort >= 1 && apiPort <= 65535).toBe(true);
      const response = await page.request.get(`http://127.0.0.1:${apiPort}${downloadPath}`, {
        maxRedirects: 0,
        headers: { Authorization: `Bearer ${sessionId}` },
      });
      return response.status();
    }

    // B（A 团队 viewer，成员）可通过该链接下载
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    await login(pageB, accounts.b.email, accounts.b.password);
    expect(await fetchWithSession(pageB)).toBe(200);

    // 浏览器级下载（D22 补测）：page.request 是 Node 层请求、不经浏览器 CORS 预检，
    // 曾漏测 GET-only 自定义 api 路由预检失败缺陷。这里走真实点击 → download 事件链路。
    await pageB.goto('/team');
    const switchToATeam = pageB.getByRole('button', { name: aTeamName(), exact: true });
    await expect(switchToATeam).toBeVisible({ timeout: 30000 });
    await switchToATeam.click();
    await pageB.goto('/studio/exports');
    const bDownloadButton = pageB.locator('button[data-download-job]').first();
    await expect(bDownloadButton).toBeVisible({ timeout: 30000 });
    const [browserDownload] = await Promise.all([
      pageB.waitForEvent('download', { timeout: 60000 }),
      bDownloadButton.click(),
    ]);
    expect(browserDownload.suggestedFilename()).toMatch(/\.(pdf|zip|png)$/);

    // C（与 A 团队无关的新账号）访问同一 URL：404，不暴露任务存在性
    const ctxC = await browser.newContext();
    const pageC = await ctxC.newPage();
    await signup(pageC, accounts.c.email, accounts.c.password);
    expect(await fetchWithSession(pageC)).toBe(404);

    await ctxA.close();
    await ctxB.close();
    await ctxC.close();
  });

  test('席位配额：Free 档第 4 名成员被拒并提示升级；非 owner 无管理入口', { timeout: 180000 }, async ({ browser }) => {
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();
    const ctxD = await browser.newContext();
    const pageD = await ctxD.newPage();
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();

    // D 先注册（成为可邀请用户）
    await signup(pageD, accounts.d.email, accounts.d.password);

    // A 团队当前席位：A + B = 2/3；添加 C 后 3/3 满
    await login(pageA, accounts.a.email, accounts.a.password);
    await pageA.goto('/team');
    await pageA.getByLabel('添加成员（对方需已注册）').fill(accounts.c.email);
    await pageA.getByRole('button', { name: '添加', exact: true }).click();
    await expect(pageA.getByText(accounts.c.email)).toBeVisible({ timeout: 15000 });
    await expect(pageA.getByText(/席位 3\/3/)).toBeVisible({ timeout: 15000 });
    const inviteEmail = pageA.getByLabel('添加成员（对方需已注册）');
    await expect(inviteEmail).toHaveValue('', { timeout: 15000 });

    // 第 4 人（D）被席位配额拒绝，文案含上限与升级引导
    await inviteEmail.fill(accounts.d.email);
    await pageA.getByRole('button', { name: '添加', exact: true }).click({ timeout: 15000 });
    await expect(pageA.getByText('席位已达上限', { exact: false })).toBeVisible({ timeout: 15000 });

    // B（viewer）在 /team 是只读视图：先切到 A 团队（新 context 默认回到 B 自己的团队）
    await login(pageB, accounts.b.email, accounts.b.password);
    await pageB.goto('/team');
    const switchToA = pageB.getByRole('button', { name: aTeamName(), exact: true });
    await expect(switchToA).toBeVisible({ timeout: 30000 });
    await switchToA.click();
    await expect(pageB.getByText('你是团队成员，以下为只读视图。')).toBeVisible({ timeout: 30000 });
    await expect(pageB.getByLabel('添加成员（对方需已注册）')).toHaveCount(0);
    await expect(pageB.getByRole('button', { name: '移除', exact: true })).toHaveCount(0);

    await ctxA.close();
    await ctxD.close();
    await ctxB.close();
  });
});
