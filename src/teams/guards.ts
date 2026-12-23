// M6 团队鉴权与用量守卫：所有团队维度 operations 的唯一入口。
// 越权语义：非成员一律 404（不暴露团队存在性）；成员但权限不足 403（带可读文案）。
// 注意：prisma 参数采用 Wasp context.entities 的 PascalCase 键风格。
import { HttpError } from "wasp/server";
import type { PrismaClient } from "wasp/server";
import type { Membership, Team } from "wasp/entities";

import {
  hasPermission,
  permissionLabel,
  ROLE_LABELS,
  type TeamPermission,
  type TeamRole,
} from "./roles";
import { monthStartUtc, resolvePlanTier, type TeamPlanTier, type TeamUsage } from "./quota";

type UserDelegate = PrismaClient["user"];
type TeamDelegate = PrismaClient["team"];
type MembershipDelegate = PrismaClient["membership"];
type DraftDelegate = PrismaClient["studioDraft"];
type ExportJobDelegate = PrismaClient["exportJob"];

export type TeamMembershipContext = {
  team: Team;
  membership: Membership;
};

// 确保用户至少属于一个团队：新用户首次调用时创建「个人默认团队」并成为 owner；
// 存量用户团队由 migration backfill 提供，此函数幂等。
export async function ensureDefaultTeam(
  prisma: { User: UserDelegate; Team: TeamDelegate; Membership: MembershipDelegate },
  userId: string,
): Promise<Team> {
  const existing = await prisma.Membership.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { team: true },
  });
  if (existing) {
    return existing.team;
  }

  const user = await prisma.User.findUnique({
    where: { id: userId },
    select: { username: true, email: true },
  });
  const displayName = user?.username || user?.email?.split("@")[0] || "我的";

  return prisma.Team.create({
    data: {
      name: `${displayName} 的团队`,
      ownerId: userId,
      memberships: {
        create: { userId, role: "owner" },
      },
    },
  });
}

export async function requireTeamMembership(
  membershipDelegate: MembershipDelegate,
  userId: string,
  teamId: string,
): Promise<TeamMembershipContext> {
  if (!teamId) {
    throw new HttpError(400, "缺少团队参数");
  }

  const membership = await membershipDelegate.findUnique({
    where: { userId_teamId: { userId, teamId } },
    include: { team: true },
  });
  if (!membership) {
    throw new HttpError(404, "团队不存在或你不是该团队成员");
  }

  return { team: membership.team, membership };
}

export async function requireTeamPermission(
  membershipDelegate: MembershipDelegate,
  userId: string,
  teamId: string,
  permission: TeamPermission,
): Promise<TeamMembershipContext> {
  const context = await requireTeamMembership(
    membershipDelegate,
    userId,
    teamId,
  );
  const { membership } = context;

  if (!hasPermission(membership.role, permission)) {
    throw new HttpError(
      403,
      `当前角色「${ROLE_LABELS[membership.role as TeamRole] ?? membership.role}」没有${permissionLabel(permission)}权限`,
    );
  }

  return context;
}

// 三维用量：席位（成员数）、草稿数、当月成功导出数（status=done，失败不扣、重试不重复扣）
export async function getTeamUsage(
  prisma: {
    Membership: MembershipDelegate;
    StudioDraft: DraftDelegate;
    ExportJob: ExportJobDelegate;
  },
  teamId: string,
): Promise<TeamUsage> {
  const [seats, drafts, monthlyExports] = await Promise.all([
    prisma.Membership.count({ where: { teamId } }),
    prisma.StudioDraft.count({ where: { teamId } }),
    prisma.ExportJob.count({
      where: {
        teamId,
        status: "done",
        createdAt: { gte: monthStartUtc() },
      },
    }),
  ]);
  return { seats, drafts, monthlyExports };
}

// 团队档位 = owner 的用户级订阅状态映射（D19）
export async function getTeamPlanTier(
  prisma: { Team: TeamDelegate; User: UserDelegate },
  teamId: string,
): Promise<TeamPlanTier> {
  const team = await prisma.Team.findUnique({
    where: { id: teamId },
    select: { ownerId: true },
  });
  if (!team) {
    throw new HttpError(404, "团队不存在");
  }

  const owner = await prisma.User.findUnique({
    where: { id: team.ownerId },
    select: { subscriptionStatus: true, subscriptionPlan: true },
  });
  return resolvePlanTier({
    subscriptionStatus: owner?.subscriptionStatus ?? null,
    subscriptionPlan: owner?.subscriptionPlan ?? null,
  });
}
