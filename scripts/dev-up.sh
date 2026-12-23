#!/usr/bin/env bash
# M7 一键启动（开发模式）：环境自检 → .env 就位 → dev DB 拉起 → 迁移 → 种子 → git hooks → wasp start
# 新机器前置（一次性）：Node 24、Wasp 0.26.2（https://wasp.sh/docs/quick-start）、Docker。
# 用法：bash scripts/dev-up.sh（结尾 attach 到 wasp start，Ctrl+C 停止）
# 演示栈（免 node/wasp，纯 docker）见 docker-compose.yml 与 README。
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "✗ $1" >&2; exit 1; }
step() { printf '\n▶ %s\n' "$1"; }

step "1/6 环境自检（node 24 / wasp 0.26 / docker）"
node -e 'const v=process.versions.node.split("."); if (Number(v[0])<24) process.exit(1)' || fail "需要 Node 24+（当前 $(node -v)）"
command -v wasp >/dev/null || fail "未安装 Wasp CLI：https://wasp.sh/docs/quick-start#installation"
docker info >/dev/null 2>&1 || fail "Docker 未运行（dev 数据库依赖）"
echo "  node $(node -v) · wasp $(wasp version 2>/dev/null | head -1) · docker ok"

step "2/6 .env 文件（缺则从样例复制）"
[ -f .env.server ] || { cp .env.server.example .env.server; echo "  已生成 .env.server（按需修改）"; }
[ -f .env.client ] || { cp .env.client.example .env.client; echo "  已生成 .env.client"; }

step "3/6 dev 数据库（Wasp 托管容器）"
DB_CONTAINER="$(docker ps --format '{{.Names}}' | grep '^wasp-dev-db' | head -1 || true)"
if [ -z "$DB_CONTAINER" ]; then
  echo "  容器未运行，后台拉起（日志 /tmp/wasp-db.log）…"
  nohup wasp start db > /tmp/wasp-db.log 2>&1 &
  for _ in $(seq 1 30); do
    DB_CONTAINER="$(docker ps --format '{{.Names}}' | grep '^wasp-dev-db' | head -1 || true)"
    [ -n "$DB_CONTAINER" ] && break
    sleep 2
  done
  [ -n "$DB_CONTAINER" ] || fail "dev 数据库容器未能启动，看 /tmp/wasp-db.log"
fi
echo "  容器：$DB_CONTAINER"

# DATABASE_URL 直连写入（wasp db seed / migrate 命令发现托管容器不稳，显式 URL 最稳）
if ! grep -q '^DATABASE_URL=' .env.server; then
  DB_USER="$(docker exec "$DB_CONTAINER" printenv POSTGRES_USER)"
  DB_PASS="$(docker exec "$DB_CONTAINER" printenv POSTGRES_PASSWORD)"
  DB_NAME="$(docker exec "$DB_CONTAINER" printenv POSTGRES_DB)"
  {
    echo ""
    echo "# dev-up.sh 自动写入（指向本机托管 dev 容器）"
    echo "DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@localhost:5432/${DB_NAME}"
  } >> .env.server
  echo "  已把 DATABASE_URL 写入 .env.server"
fi

step "4/6 安装项目依赖并迁移数据库"
wasp install
if [ "$(uname -s)" = Linux ]; then
  npx playwright install --with-deps chromium
else
  npx playwright install chromium
fi
wasp db migrate-dev

step "5/6 种子数据（幂等：演示账号 demo@wuliao.local / Wuliao!Demo2026）"
wasp db seed

step "6/6 git hooks（提交即跑单测，红灯阻断 commit）"
git config core.hooksPath .githooks
echo "  core.hooksPath = .githooks"

printf '\n✅ 就绪。启动 dev server（http://localhost:3000；Ctrl+C 停止）\n\n'
exec wasp start
