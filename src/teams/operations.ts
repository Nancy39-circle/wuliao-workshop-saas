// M6 团队管理 operations：团队列表（含配额）、成员增删改、退出团队。
import { HttpError } from "wasp/server";
import type {
  AddTeamMember,
  GetTeamMembers,
  LeaveTeam,
  ListMyTeams,
  RemoveTeamMember,
  UpdateTeamMemberRole,
} from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";

import { assignableRoles, isValidRole, TeamRole } from "./roles";
import { assertWithinLimits, PLAN_LIMITS, type TeamPlanTier } from "./quota";
import {
  ensureDefaultTeam,
  getTeamPlanTier,
  getTeamUsage,
  requireTeamMembership,
  requireTeamPermission,
} from "./guards";

const teamIdSchema = z.string().min(1);

const addTeamMemberInputSchema = z.object({
  teamId: teamIdSchema,
  email: z.string().email(),
  role: z.enum(["editor", "viewer"]),
});

const updateTeamMemberRoleInputSchema = z.object({
  teamId: teamIdSchema,
  membershipId: z.string().min(1),
  role: z.enum(["editor", "viewer"]),
});

const removeTeamMemberInputSchema = z.object({
  teamId: teamIdSchema,
  membershipId: z.string().min(1),
});

const leaveTeamInputSchema = z.object({
  teamId: teamIdSchema,
});

const getTeamMembersInputSchema = z.object({
  teamId: teamIdSchema,
});

export type TeamMemberPayload = {
  membershipId: string;
  userId: string;
  email: string | null;
  username: string | null;
  role: string;
  joinedAt: string;
};

export type TeamQuotaSummary = {
  planTier: TeamPlanTier;
  limits: { seats: number; drafts: number; monthlyExports: number };
  usage: { seats: number; drafts: number; monthlyExports: number };
};

export type MyTeamPayload = {
  teamId: string;
  name: string;
  role: string;
  isOwner: boolean;
  quota: TeamQuotaSummary;
};

export const listMyTeams: ListMyTeams<void, MyTeamPayload[]> = async (
  _args,
  context,
) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  await ensureDefaultTeam(context.entities, context.user.id);

  const memberships = await context.entities.Membership.findMany({
    where: { userId: context.user.id },
    include: { team: true },
    orderBy: { createdAt: "asc" },
  });

  const teams = await Promise.all(
    memberships.map(async (membership) => {
      const [planTier, usage] = await Promise.all([
        getTeamPlanTier(context.entities, membership.teamId),
        getTeamUsage(context.entities, membership.teamId),
      ]);
      return {
        teamId: membership.teamId,
        name: membership.team.name,
        role: membership.role,
        isOwner: membership.role === TeamRole.Owner,
        quota: { planTier, limits: PLAN_LIMITS[planTier], usage },
      };
    }),
  );

  return teams;
};

export const addTeamMember: AddTeamMember<
  z.infer<typeof addTeamMemberInputSchema>,
  { membershipId: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId, email, role } = ensureArgsSchemaOrThrowHttpError(
    addTeamMemberInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "manageMembers",
  );

  const normalizedEmail = email.trim().toLowerCase();
  // 大小写不敏感匹配，兼容存量未规范化的 User.email（D21）
  const targetUser = await context.entities.User.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
  });
  if (!targetUser) {
    throw new HttpError(400, "该邮箱尚未注册物料工坊账号，请对方先注册后再邀请");
  }
  if (targetUser.id === context.user.id) {
    throw new HttpError(400, "不能把自己添加为成员");
  }

  const existing = await context.entities.Membership.findUnique({
    where: { userId_teamId: { userId: targetUser.id, teamId } },
  });
  if (existing) {
    throw new HttpError(409, "该用户已经是团队成员");
  }

  // 席位配额（D20）：加一人后的预期数不得超过上限
  const planTier = await getTeamPlanTier(context.entities, teamId);
  const usage = await getTeamUsage(context.entities, teamId);
  const seatCheck = assertWithinLimits("seats", usage.seats + 1, planTier);
  if (!seatCheck.ok) {
    throw new HttpError(403, seatCheck.message);
  }

  const membership = await context.entities.Membership.create({
    data: { userId: targetUser.id, teamId, role },
  });
  return { membershipId: membership.id };
};

export const updateTeamMemberRole: UpdateTeamMemberRole<
  z.infer<typeof updateTeamMemberRoleInputSchema>,
  { membershipId: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId, membershipId, role } = ensureArgsSchemaOrThrowHttpError(
    updateTeamMemberRoleInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "manageMembers",
  );
  if (!isValidRole(role) || !assignableRoles().includes(role)) {
    throw new HttpError(400, "非法角色");
  }

  const membership = await context.entities.Membership.findUnique({
    where: { id: membershipId },
  });
  if (!membership || membership.teamId !== teamId) {
    throw new HttpError(404, "成员不存在");
  }
  if (membership.role === TeamRole.Owner) {
    throw new HttpError(403, "所有者的角色不可修改");
  }

  await context.entities.Membership.update({
    where: { id: membership.id },
    data: { role },
  });
  return { membershipId: membership.id };
};

export const removeTeamMember: RemoveTeamMember<
  z.infer<typeof removeTeamMemberInputSchema>,
  { membershipId: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId, membershipId } = ensureArgsSchemaOrThrowHttpError(
    removeTeamMemberInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "manageMembers",
  );

  const membership = await context.entities.Membership.findUnique({
    where: { id: membershipId },
  });
  if (!membership || membership.teamId !== teamId) {
    throw new HttpError(404, "成员不存在");
  }
  if (membership.role === TeamRole.Owner) {
    throw new HttpError(403, "团队所有者不能被移除");
  }

  await context.entities.Membership.delete({ where: { id: membership.id } });
  return { membershipId: membership.id };
};

export const leaveTeam: LeaveTeam<
  z.infer<typeof leaveTeamInputSchema>,
  { teamId: string }
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId } = ensureArgsSchemaOrThrowHttpError(
    leaveTeamInputSchema,
    rawArgs,
  );

  const { membership } = await requireTeamMembership(
    context.entities.Membership,
    context.user.id,
    teamId,
  );
  if (membership.role === TeamRole.Owner) {
    throw new HttpError(
      403,
      "所有者不能退出自己的团队（当前版本暂不支持转让所有权）",
    );
  }

  await context.entities.Membership.delete({ where: { id: membership.id } });
  return { teamId };
};

// 成员列表：任意团队成员可查看（含 viewer）
export const getTeamMembers: GetTeamMembers<
  z.infer<typeof getTeamMembersInputSchema>,
  TeamMemberPayload[]
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId } = ensureArgsSchemaOrThrowHttpError(
    getTeamMembersInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "view",
  );

  const memberships = await context.entities.Membership.findMany({
    where: { teamId },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { id: true, email: true, username: true } },
    },
  });

  return memberships.map((membership) => ({
    membershipId: membership.id,
    userId: membership.userId,
    email: membership.user.email,
    username: membership.user.username,
    role: membership.role,
    joinedAt: membership.createdAt.toISOString(),
  }));
};
