// M6 多租户角色与权限矩阵（产品确认：三角色 owner / editor / viewer）。
// 纯函数模块，单测见 teams.test.ts。

export enum TeamRole {
  Owner = "owner",
  Editor = "editor",
  Viewer = "viewer",
}

export type TeamPermission =
  | "view" // 查看草稿、导出历史与下载产物
  | "editDraft" // 保存/修改团队草稿
  | "export" // 触发服务端导出与重试
  | "manageMembers"; // 添加/移除成员、调整角色

const PERMISSIONS_BY_ROLE: Record<TeamRole, readonly TeamPermission[]> = {
  [TeamRole.Viewer]: ["view"],
  [TeamRole.Editor]: ["view", "editDraft", "export"],
  [TeamRole.Owner]: ["view", "editDraft", "export", "manageMembers"],
};

const PERMISSION_LABELS: Record<TeamPermission, string> = {
  view: "查看",
  editDraft: "编辑草稿",
  export: "导出",
  manageMembers: "管理成员",
};

export function isValidRole(role: string): role is TeamRole {
  return (Object.values(TeamRole) as string[]).includes(role);
}

export function hasPermission(role: string, permission: TeamPermission): boolean {
  if (!isValidRole(role)) {
    return false;
  }
  return PERMISSIONS_BY_ROLE[role].includes(permission);
}

export function permissionsOf(role: string): readonly TeamPermission[] {
  return isValidRole(role) ? PERMISSIONS_BY_ROLE[role] : [];
}

export function permissionLabel(permission: TeamPermission): string {
  return PERMISSION_LABELS[permission];
}

// owner 由 Team.ownerId 决定，不能通过「添加成员/改角色」授予
export function assignableRoles(): TeamRole[] {
  return [TeamRole.Editor, TeamRole.Viewer];
}

export const ROLE_LABELS: Record<TeamRole, string> = {
  [TeamRole.Owner]: "所有者",
  [TeamRole.Editor]: "编辑者",
  [TeamRole.Viewer]: "只读成员",
};
