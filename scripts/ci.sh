#!/usr/bin/env bash
# M7 本地流水线：一条命令跑完 类型检查 → 单测 → 视觉回归/e2e → 生产构建。
# 「提交即触发自动检查」的本地实现：pre-commit 跑快检（单测），
# pre-push 跑本脚本全量（见 .githooks/）；托管 CI（.github/workflows/ci.yml）接入远端后自动生效。
#
# 用法：bash scripts/ci.sh
# 环境注意：本机 shell 若有全局 CI=true，playwright 会误判 CI 触发 retry——脚本内已统一 env -u CI。
# 分段跳过（调试用）：SKIP_TYPECHECK=1 SKIP_UNIT=1 SKIP_PLAYWRIGHT=1 SKIP_BUILD=1 bash scripts/ci.sh
# 运行全量前请先停止当前项目的 wasp start，保留数据库运行。
# Playwright 会自行拉起 dev server，在生产构建前关闭它。
set -euo pipefail
cd "$(dirname "$0")/.."

RED='\033[1;31m'; GREEN='\033[1;32m'; CYAN='\033[1;36m'
stage() { printf '\n▶ %s\n' "$1"; }
fail()  { printf '\n✗ %s\n' "$1"; exit 1; }
ok()    { printf '✓ %s\n' "$1"; }

if [ "${SKIP_TYPECHECK:-0}" != "1" ]; then
  stage "1/4 静态检查（脚本语法 + wasp compile）"
  for script in scripts/*.sh .githooks/pre-*; do bash -n "$script"; done
  node --check scripts/demo.mjs
  wasp compile || fail "类型检查未通过"
  ok "类型检查通过"
else
  stage "1/4 类型检查（SKIP_TYPECHECK=1 跳过）"
fi

if [ "${SKIP_UNIT:-0}" != "1" ]; then
  stage "2/4 单元测试（vitest）"
  npx vitest run || fail "单元测试未通过"
  ok "单元测试通过"
else
  stage "2/4 单元测试（SKIP_UNIT=1 跳过）"
fi

if [ "${SKIP_PLAYWRIGHT:-0}" != "1" ]; then
  stage "3/4 视觉回归 + e2e（playwright，视觉 10 + 团队 e2e 3 + bridge 1）"
  env -u CI node --env-file-if-exists=.env.playwright.local node_modules/@playwright/test/cli.js test || fail "playwright 未通过"
  ok "playwright 通过"
else
  stage "3/4 视觉回归 + e2e（SKIP_PLAYWRIGHT=1 跳过）"
fi

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  stage "4/4 生产构建（Wasp + Vite + server bundle）"
  wasp build || fail "Wasp 生产构建未通过"
  REACT_APP_API_URL=http://localhost:3001 \
    REACT_APP_PADDLE_CLIENT_TOKEN=test_placeholder \
    REACT_APP_PADDLE_SANDBOX_MODE=true npx vite build || fail "客户端生产构建未通过"
  npm --prefix .wasp/out/server run bundle || fail "服务端 bundle 未通过"
  ok "生产构建通过"
else
  stage "4/4 生产构建（SKIP_BUILD=1 跳过）"
fi

printf '\n%s\n' "流水线已完成（未跳过的检查均通过）"
