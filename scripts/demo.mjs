// M7 演示脚本：走完产品核心故事——登录 → 取团队 → 触发服务端导出 → 等待完成 → 下载实物 PDF。
// 用途：① 快速演示（数十秒出实物）；② 流水线级 smoke（CI / Compose 栈皆可指向）。
// 依赖：Node 24 全局 fetch；superjson 自根 node_modules（operations 协议与 Wasp 客户端一致）。
// 用法：
//   node scripts/demo.mjs                                    # dev server（API :3001 直连）
//   API_BASE=http://localhost:8080 node scripts/demo.mjs     # Docker Compose 演示栈（nginx 单入口）
//   FORMAT=png node scripts/demo.mjs                         # 导出 PNG（多页打 ZIP）
import { serialize, deserialize } from 'superjson';
import { mkdir, writeFile } from 'node:fs/promises';
import { exec } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

// 演示账号（与 src/server/scripts/seedDemoData.ts 保持同步，改密码请同步三处：seed / 本文件 / README）
const DEMO_EMAIL = 'demo@wuliao.local';
const DEMO_PASSWORD = 'Wuliao!Demo2026';

const API_BASE = (process.env.API_BASE || 'http://localhost:3001').replace(/\/$/, '');
const FORMAT = process.env.FORMAT === 'png' ? 'png' : 'pdf';
const OUTPUT_DIR = path.resolve('demo-output');

let sessionId = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (msg) => console.log(`[demo] ${msg}`);

async function callOperation(name, args) {
  const res = await fetch(`${API_BASE}/operations/${name}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(sessionId ? { Authorization: `Bearer ${sessionId}` } : {}),
    },
    body: JSON.stringify(serialize(args)),
  });
  if (!res.ok) {
    throw new Error(`操作 ${name} 失败（${res.status}）：${(await res.text()).slice(0, 300)}`);
  }
  return deserialize(await res.json());
}

async function main() {
  const started = Date.now();
  step(`目标 ${API_BASE} · 导出格式 ${FORMAT.toUpperCase()}`);

  // 1) 登录（Wasp email auth：POST /auth/email/login → sessionId，即 Bearer token）
  const loginRes = await fetch(`${API_BASE}/auth/email/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
  });
  if (!loginRes.ok) {
    throw new Error(`登录失败（${loginRes.status}）：${await loginRes.text()}——请先跑种子（wasp db seed）`);
  }
  sessionId = (await loginRes.json()).sessionId;
  step(`登录成功：${DEMO_EMAIL}`);

  // 2) 取团队
  const teams = await callOperation('list-my-teams', {});
  const team = teams[0];
  if (!team?.teamId) throw new Error('演示账号没有团队——种子数据不完整，请重跑 wasp db seed');
  const teamId = team.teamId;
  step(`团队：${team.name}（角色 ${team.role}）`);

  // 3) 触发服务端导出
  step(`触发服务端导出（${FORMAT.toUpperCase()}）…`);
  const { id: jobId } = await callOperation('request-export', { teamId, format: FORMAT });

  // 4) 轮询任务状态（3s 间隔，最长 150s）
  let job = null;
  for (let i = 0; i < 50; i++) {
    await sleep(3000);
    const jobs = await callOperation('get-my-export-jobs', { teamId });
    job = jobs.find((j) => j.id === jobId);
    if (job && (job.status === 'done' || job.status === 'failed')) break;
    process.stdout.write(`    状态 ${job?.status ?? 'pending'}…\r`);
  }
  if (!job || job.status !== 'done') {
    throw new Error(`导出未完成：${job ? `${job.status}（${job.error ?? '无错误信息'}）` : '任务未出现在历史里'}`);
  }
  step(`导出完成：${job.pageCount} 页 · 尝试 ${job.attempts} 次`);

  // 5) 下载产物
  await mkdir(OUTPUT_DIR, { recursive: true });
  const dl = await fetch(`${API_BASE}/api/exports/${job.id}/download`, {
    headers: { Authorization: `Bearer ${sessionId}` },
  });
  if (!dl.ok) throw new Error(`下载失败（${dl.status}）：${await dl.text()}`);
  const buffer = Buffer.from(await dl.arrayBuffer());
  const fileName = `demo-${new Date().toISOString().replace(/[:.]/g, '-')}.${job.fileName.split('.').pop()}`;
  await writeFile(path.join(OUTPUT_DIR, fileName), buffer);

  // 6) 校验魔数（PDF %PDF / PNG \x89PNG / ZIP PK）
  const magic = buffer.subarray(0, 4).toString('latin1');
  const ok = FORMAT === 'pdf' ? magic.startsWith('%PDF') : magic.charCodeAt(0) === 0x89 || magic.startsWith('PK');
  if (!ok) throw new Error(`产物魔数异常：${JSON.stringify(magic)}`);

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\n[demo] ✅ 全链路走通（${seconds}s）：${OUTPUT_DIR}/${fileName}（${(buffer.length / 1024 / 1024).toFixed(2)} MB）`);
  if (process.platform === 'darwin' && !process.env.DEMO_NO_OPEN) {
    exec(`open "${OUTPUT_DIR}"`);
  }
}

main().catch((err) => {
  console.error(`\n[demo] ❌ ${err.message}`);
  process.exit(1);
});
