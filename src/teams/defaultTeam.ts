import { prisma } from 'wasp/server';

// M6 过渡层：schema 已将 StudioDraft / ExportJob 的 teamId 设为 required（migration
// 20261223093000 已 backfill 存量数据）。写入侧先落到「用户作为 owner 的默认团队」，
// 与 backfill 语义一致，保证单用户行为不回归；团队维度的查询隔离与角色权限矩阵
// 属 M6 主体范围，不在此实现。
export async function ensureDefaultTeamId(userId: string, fallbackTeamName: string): Promise<string> {
  const membership = await prisma.membership.findFirst({
    where: { userId, role: 'owner' },
    orderBy: { createdAt: 'asc' },
  });
  if (membership) {
    return membership.teamId;
  }

  // 新注册用户尚未有团队时的兜底（backfill 只覆盖存量用户）
  const team = await prisma.team.create({
    data: {
      name: fallbackTeamName,
      ownerId: userId,
      memberships: { create: { userId, role: 'owner' } },
    },
  });
  return team.id;
}

export function defaultTeamNameForUser(username: string | null | undefined, email: string | null | undefined): string {
  const base = username || email?.split('@')[0] || '我的';
  return `${base} 的团队`;
}
