#!/usr/bin/env bash
# M6 配额超额评审辅助（demo 专用，不进产品逻辑）：
# 给指定账号的个人默认团队插入 10 条「当月已完成」导出任务，使 Free 档月导出配额
# 呈现为 10/10，便于评审「超额提示 + 升级引导」链路。
#
# 用法：
#   1. 先在 UI 注册目标账号并进入一次 /studio（触发默认团队懒建），如 m6-quota@test.local
#   2. bash scripts/m6-fill-quota.sh m6-quota@test.local
#   3. 刷新 /studio/exports：应显示「本月导出 10/10（Free 档）」
#   4. 点「导出当前草稿 PDF」→ 应出现红色提示：本月导出额度已用完（10/10，Free 档）…
#   5. 提示文案中带升级 Pro 引导（/pricing）
#
# 注意：插入的是 status=done 的历史任务，无产物文件（fileName 为空，不影响配额计数——
# 配额按 done 计数，与产物存在无关）。
set -euo pipefail

EMAIL="${1:?用法: bash scripts/m6-fill-quota.sh <email>}"
DB_CONTAINER="$(docker ps --format '{{.Names}}' | grep '^wasp-dev-db' | head -1)"
if [ -z "$DB_CONTAINER" ]; then
  echo "未找到 wasp dev 数据库容器（wasp-dev-db-*），请先启动 wasp start" >&2
  exit 1
fi

INSERTED="$(docker exec -i "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -t -A' <<SQL
WITH target AS (
  SELECT u.id AS user_id, t.id AS team_id
  FROM "User" u
  JOIN "Team" t ON t."ownerId" = u.id
  WHERE u.email = '${EMAIL}'
)
INSERT INTO "ExportJob" ("id", "createdAt", "updatedAt", "userId", "teamId", "title", "format", "status", "draftJson", "attempts", "pageCount", "fileName", "error")
SELECT
  gen_random_uuid()::text,
  now() - (interval '1 hour' * g),
  now() - (interval '1 hour' * g),
  target.user_id,
  target.team_id,
  '配额演示任务 ' || g,
  'pdf',
  'done',
  '{}'::jsonb,
  1,
  3,
  NULL,
  NULL
FROM target, generate_series(1, 10) AS g
RETURNING 1;
SQL
)"

COUNT="$(printf '%s\n' "$INSERTED" | grep -c '^1$')"
echo "已为 ${EMAIL} 的团队插入 ${COUNT} 条当月已完成导出任务"
