// M6 配额（产品确认：Free/Pro 两档，席位/草稿/月导出三维）。
// 档位由团队 owner 的用户级订阅状态决定（D19：用户级订阅联动团队配额）。
// 纯函数部分单测见 teams.test.ts；DB 用量查询见 guards.ts 的 getTeamUsage。

export enum TeamPlanTier {
  Free = "free",
  Pro = "pro",
}

export type PlanLimits = {
  seats: number;
  drafts: number;
  monthlyExports: number;
};

export const PLAN_LIMITS: Record<TeamPlanTier, PlanLimits> = {
  [TeamPlanTier.Free]: { seats: 3, drafts: 5, monthlyExports: 10 },
  [TeamPlanTier.Pro]: { seats: 10, drafts: 200, monthlyExports: 300 },
};

export const PLAN_LABELS: Record<TeamPlanTier, string> = {
  [TeamPlanTier.Free]: "Free",
  [TeamPlanTier.Pro]: "Pro",
};

// 订阅状态 → 团队档位：active / cancel_at_period_end 按订阅 plan 生效（宽限到期），
// past_due / deleted / 未订阅一律回 Free（D20）。
export function resolvePlanTier(input: {
  subscriptionStatus: string | null;
  subscriptionPlan: string | null;
}): TeamPlanTier {
  const paying =
    input.subscriptionStatus === "active" ||
    input.subscriptionStatus === "cancel_at_period_end";
  if (paying && input.subscriptionPlan === "pro") {
    return TeamPlanTier.Pro;
  }
  return TeamPlanTier.Free;
}

export type TeamUsage = {
  seats: number;
  drafts: number;
  monthlyExports: number;
};

export type QuotaKind = "seats" | "drafts" | "monthlyExports";

const QUOTA_LABELS: Record<QuotaKind, string> = {
  seats: "席位",
  drafts: "草稿",
  monthlyExports: "本月导出",
};

export function quotaLimitLabel(kind: QuotaKind, tier: TeamPlanTier): string {
  const limits = PLAN_LIMITS[tier];
  return `${QUOTA_LABELS[kind]}上限 ${limits[kind]} 次/月（${PLAN_LABELS[tier]} 档）`;
}

// 断言用量未超限。seats 传入「加一人后的预期数」，其余传当前值。
export function assertWithinLimits(
  kind: QuotaKind,
  usage: number,
  tier: TeamPlanTier,
): { ok: true } | { ok: false; message: string } {
  const limit = PLAN_LIMITS[tier][kind];
  if (usage <= limit) {
    return { ok: true };
  }

  const label = QUOTA_LABELS[kind];
  const period = kind === "monthlyExports" ? "次/月" : "个";
  const message =
    kind === "monthlyExports"
      ? `本月导出额度已用完（${limit}/${limit}，${PLAN_LABELS[tier]} 档）。升级 Pro 可获得每月 ${PLAN_LIMITS[TeamPlanTier.Pro].monthlyExports} 次导出。`
      : `${label}已达上限（${limit}/${limit}，${PLAN_LABELS[tier]} 档）。升级 Pro 可扩展至 ${PLAN_LIMITS[TeamPlanTier.Pro][kind]} ${period}。`;
  return { ok: false, message };
}

// 月度导出配额按 UTC 自然月统计（部署时区无关，口径确定；D20）
export function monthStartUtc(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
