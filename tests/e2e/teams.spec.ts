// M6 双账号交叉越权验证（M6 验收核心 · 前端一体化改版后迁移到原生工作台）：
// 1. owner 邀请 viewer → viewer 在 /studio 的服务端与本地导出入口被禁用并提示只读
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
  const necessary = page.getByRole('button', { name: '仅接受必要项' });
  if (await necessary.isVisible().catch(() => false)) {
    await necessary.click();
  }
}

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await acceptCookies(page);
  await page.getByLabel('邮箱', { exact: true }).fill(email);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('**/studio', { timeout: 30000 });
  await expect(page.getByLabel('参会人名单')).toBeVisible({ timeout: 30000 });
}

// 邮箱验证兜底：优先使用显式配置的本机测试库（CI 传 PLAYWRIGHT_DATABASE_URL），
// 否则使用本机 Wasp 开发容器。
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
    { stdio: ['pipe', 'pipe', 'pipe'] },
  )
    .toString()
    .trim();
  if (!container) {
    throw new Error('未找到 wasp dev 数据库容器，且未提供 PLAYWRIGHT_DATABASE_URL');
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
      await expect(page.getByLabel('参会人名单')).toBeVisible({ timeout: 30000 });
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

// 载入示例名单并等待自动保存（debounce 800ms）
async function seedDraftInStudio(page: Page) {
  await page.getByRole('button', { name: '载入示例名单' }).click();
  await expect(page.getByText('示例名单 · 已保存', { exact: true })).toBeVisible({ timeout: 15000 });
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

    // B 以 viewer 身份回到 /studio：只读提示 + 服务端/本地导出按钮全部禁用
    await pageB.goto('/studio');
    await expect(pageB.getByText('你是该团队的只读成员', { exact: false })).toBeVisible({ timeout: 30000 });
    await expect(pageB.getByRole('button', { name: '导出 PDF', exact: true })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: '导出 PNG', exact: true })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: '本页 PNG', exact: true })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: '全部 ZIP', exact: true })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: '浏览器打印 PDF', exact: true })).toBeDisabled();
    await expect(pageB.getByRole('button', { name: '打印交付单', exact: true })).toBeDisabled();

    // 导出历史页：只读提示，重试入口随角色禁用（仅有失败任务时出现）
    await pageB.goto('/studio/exports');
    await expect(pageB.getByText('你是该团队的只读成员，不能发起导出或重试。')).toBeVisible({ timeout: 30000 });

    await ctxA.close();
    await ctxB.close();
  });

  test('团队隔离：A 团队产物 viewer 可下载、非成员 404', { timeout: 240000 }, async ({ browser }) => {
    const ctxA = await browser.newContext();
    const pageA = await ctxA.newPage();

    // A 登录，载入示例名单并立即导出 PDF（先保存最新草稿再入队）
    await login(pageA, accounts.a.email, accounts.a.password);
    await seedDraftInStudio(pageA);
    const submitted = pageA.waitForResponse(response => response.url().endsWith('/operations/request-export') && response.ok());
    await pageA.getByRole('button', { name: '导出 PDF', exact: true }).click();
    await submitted;
    await pageA.getByRole('link', { name: '查看导出历史' }).click();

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
