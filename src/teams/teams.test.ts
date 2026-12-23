import { describe, expect, it } from 'vitest';

import {
  assignableRoles,
  hasPermission,
  isValidRole,
  permissionsOf,
  TeamRole,
} from './roles';
import {
  assertWithinLimits,
  monthStartUtc,
  PLAN_LIMITS,
  resolvePlanTier,
  TeamPlanTier,
} from './quota';

describe('roles 权限矩阵', () => {
  it('viewer 只能查看', () => {
    expect(hasPermission(TeamRole.Viewer, 'view')).toBe(true);
    expect(hasPermission(TeamRole.Viewer, 'editDraft')).toBe(false);
    expect(hasPermission(TeamRole.Viewer, 'export')).toBe(false);
    expect(hasPermission(TeamRole.Viewer, 'manageMembers')).toBe(false);
  });

  it('editor 可查看/编辑/导出但不能管成员', () => {
    expect(hasPermission(TeamRole.Editor, 'view')).toBe(true);
    expect(hasPermission(TeamRole.Editor, 'editDraft')).toBe(true);
    expect(hasPermission(TeamRole.Editor, 'export')).toBe(true);
    expect(hasPermission(TeamRole.Editor, 'manageMembers')).toBe(false);
  });

  it('owner 拥有全部权限', () => {
    expect(permissionsOf(TeamRole.Owner)).toEqual([
      'view',
      'editDraft',
      'export',
      'manageMembers',
    ]);
  });

  it('owner 不可被分配给他人（管理动作只允许 editor/viewer）', () => {
    expect(assignableRoles()).toEqual([TeamRole.Editor, TeamRole.Viewer]);
  });

  it('非法角色一律无权限', () => {
    expect(isValidRole('admin')).toBe(false);
    expect(hasPermission('admin', 'view')).toBe(false);
    expect(hasPermission('', 'export')).toBe(false);
    expect(permissionsOf('root')).toEqual([]);
  });
});

describe('quota 档位映射（用户级订阅联动）', () => {
  it('active + pro → Pro', () => {
    expect(
      resolvePlanTier({ subscriptionStatus: 'active', subscriptionPlan: 'pro' }),
    ).toBe(TeamPlanTier.Pro);
  });

  it('cancel_at_period_end 视为宽限期内仍按订阅档（pro → Pro）', () => {
    expect(
      resolvePlanTier({
        subscriptionStatus: 'cancel_at_period_end',
        subscriptionPlan: 'pro',
      }),
    ).toBe(TeamPlanTier.Pro);
  });

  it('past_due / deleted / 未订阅 → Free', () => {
    expect(
      resolvePlanTier({ subscriptionStatus: 'past_due', subscriptionPlan: 'pro' }),
    ).toBe(TeamPlanTier.Free);
    expect(
      resolvePlanTier({ subscriptionStatus: 'deleted', subscriptionPlan: 'pro' }),
    ).toBe(TeamPlanTier.Free);
    expect(
      resolvePlanTier({ subscriptionStatus: null, subscriptionPlan: null }),
    ).toBe(TeamPlanTier.Free);
  });

  it('active 但 plan 是 hobby（非 pro）→ Free', () => {
    expect(
      resolvePlanTier({ subscriptionStatus: 'active', subscriptionPlan: 'hobby' }),
    ).toBe(TeamPlanTier.Free);
  });
});

describe('quota 断言边界', () => {
  it('Free 月导出：第 10 次允许、第 11 次拒绝', () => {
    expect(assertWithinLimits('monthlyExports', 10, TeamPlanTier.Free).ok).toBe(true);
    const blocked = assertWithinLimits('monthlyExports', 11, TeamPlanTier.Free);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.message).toContain('本月导出额度已用完');
      expect(blocked.message).toContain('10/10');
    }
  });

  it('超额文案引导升级且包含 Pro 档数字', () => {
    const blocked = assertWithinLimits('monthlyExports', 11, TeamPlanTier.Free);
    if (!blocked.ok) {
      expect(blocked.message).toContain('300');
    }
    const seatsBlocked = assertWithinLimits('seats', 4, TeamPlanTier.Free);
    if (!seatsBlocked.ok) {
      expect(seatsBlocked.message).toContain('席位');
      expect(seatsBlocked.message).toContain('10');
    }
  });

  it('Pro 档上限来自 PLAN_LIMITS', () => {
    expect(PLAN_LIMITS[TeamPlanTier.Pro]).toEqual({
      seats: 10,
      drafts: 200,
      monthlyExports: 300,
    });
    expect(assertWithinLimits('seats', 10, TeamPlanTier.Pro).ok).toBe(true);
    expect(assertWithinLimits('seats', 11, TeamPlanTier.Pro).ok).toBe(false);
  });

  it('月起点为 UTC 自然月 1 号', () => {
    const start = monthStartUtc(new Date(Date.UTC(2026, 11, 23, 8, 30)));
    expect(start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });
});
