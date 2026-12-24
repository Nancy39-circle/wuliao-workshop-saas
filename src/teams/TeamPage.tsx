// M6 团队管理页（前端一体化改版）：成员列表、owner 添加成员/改角色/移除、非 owner 只读；
// 席位与套餐用量展示。团队上下文复用 App 外层 context：顶栏与页面切换团队即时生效，不整页刷新。
import { useState } from 'react';
import { Link } from 'react-router';
import { useOutletContext } from 'react-router';
import {
  addTeamMember,
  getTeamMembers,
  leaveTeam,
  removeTeamMember,
  updateTeamMemberRole,
  useAction,
  useQuery,
} from 'wasp/client/operations';
import { useAuth } from 'wasp/client/auth';
import { routes } from 'wasp/client/router';

import { PLAN_LABELS, TeamPlanTier } from './quota';
import { ROLE_LABELS, TeamRole, type TeamRole as TeamRoleType } from './roles';
import type { ProductTeamContext } from './useCurrentTeam';

type TeamMemberRow = {
  membershipId: string;
  userId: string;
  email: string | null;
  username: string | null;
  role: string;
  joinedAt: string;
};

function roleLabel(role: string): string {
  return ROLE_LABELS[role as TeamRoleType] ?? role;
}

function displayName(member: TeamMemberRow): string {
  return member.email ?? member.username ?? '未知用户';
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleDateString('zh-CN');
}

export function TeamPage() {
  const { data: user } = useAuth();
  const { teams, currentTeam, setCurrentTeam, isTeamLoading, isTeamError, refetchTeams } =
    useOutletContext<ProductTeamContext>();

  const { data: members, isLoading: isMembersLoading, refetch: refetchMembers } =
    useQuery(getTeamMembers, currentTeam ? { teamId: currentTeam.teamId } : undefined);

  const addMemberAction = useAction(addTeamMember);
  const updateRoleAction = useAction(updateTeamMemberRole);
  const removeMemberAction = useAction(removeTeamMember);
  const leaveTeamAction = useAction(leaveTeam);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<string>(TeamRole.Viewer);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  const isOwner = currentTeam?.role === TeamRole.Owner;
  const quota = currentTeam?.quota;

  async function runTeamAction(task: () => Promise<unknown>) {
    setActionError('');
    try {
      await task();
      await refetchMembers();
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : '操作失败，请稍后重试';
      setActionError(message);
    }
  }

  async function handleInvite() {
    if (!currentTeam || !inviteEmail.trim()) {
      return;
    }
    setIsSubmitting(true);
    try {
      await runTeamAction(() =>
        addMemberAction({
          teamId: currentTeam.teamId,
          email: inviteEmail.trim(),
          role: inviteRole as 'editor' | 'viewer',
        }),
      );
      setInviteEmail('');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isTeamLoading) {
    return <p className="wl-page-state" role="status">正在加载团队…</p>;
  }

  if (isTeamError) {
    return (
      <div className="wl-page-state wl-state-error" role="alert">
        暂时无法读取团队。 <button type="button" onClick={() => void refetchTeams()}>重试</button>
      </div>
    );
  }

  if (!currentTeam) {
    return (
      <p className="wl-page-state">还没有可用团队，请刷新页面或重新登录。</p>
    );
  }

  return (
    <div className="wl-page" aria-label="团队管理">
      <header className="wl-page-head">
        <h1>团队管理</h1>
        <p>
          团队是数据隔离边界：草稿、导出历史与产物仅团队成员可见。
          {isOwner ? '你是所有者，可以管理成员与角色。' : '你是团队成员，以下为只读视图。'}
        </p>
      </header>

      {actionError && <p className="wl-page-error" role="alert">{actionError}</p>}

      <section className="wl-panel" aria-label={currentTeam.name}>
        <div className="wl-panel-head">
          <h2>{currentTeam.name}</h2>
          <span className="wl-page-meta">
            {PLAN_LABELS[(quota?.planTier ?? TeamPlanTier.Free) as TeamPlanTier]} 档 ·
            席位 {quota?.usage.seats ?? 0}/{quota?.limits.seats ?? '-'} ·
            草稿 {quota?.usage.drafts ?? 0}/{quota?.limits.drafts ?? '-'} ·
            本月导出 {quota?.usage.monthlyExports ?? 0}/{quota?.limits.monthlyExports ?? '-'}
            {quota?.planTier === TeamPlanTier.Free && (
              <> · <a href={routes.PricingPageRoute.to}>升级 Pro</a></>
            )}
          </span>
        </div>
        <div className="wl-panel-body">
          {teams.length > 1 && (
            <div className="wl-team-switch">
              <span>切换团队：</span>
              {teams.map((team) => (
                <button
                  key={team.teamId}
                  type="button"
                  className={team.teamId === currentTeam.teamId ? 'wl-active' : undefined}
                  onClick={() => setCurrentTeam(team.teamId)}
                >
                  {team.name}
                </button>
              ))}
            </div>
          )}

          {isOwner && (
            <form
              className="wl-team-invite"
              onSubmit={(event) => {
                event.preventDefault();
                void handleInvite();
              }}
            >
              <label htmlFor="invite-email">添加成员（对方需已注册）</label>
              <input
                id="invite-email"
                type="email"
                placeholder="member@example.com"
                value={inviteEmail}
                onChange={(event) => setInviteEmail(event.target.value)}
              />
              <label htmlFor="invite-role">角色</label>
              <select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>
                <option value={TeamRole.Editor}>编辑者：可编辑草稿并导出</option>
                <option value={TeamRole.Viewer}>只读成员：仅可查看与下载</option>
              </select>
              <button type="submit" className="wl-primary" disabled={isSubmitting || !inviteEmail.trim()}>添加</button>
            </form>
          )}

          <ul className="wl-member-list">
            {isMembersLoading ? (
              <li className="wl-state" role="status">正在加载成员…</li>
            ) : (
              (members ?? []).map((member) => (
                <MemberRow
                  key={member.membershipId}
                  member={member}
                  isSelf={member.userId === user?.id}
                  isOwner={isOwner}
                  onChangeRole={(role) =>
                    void runTeamAction(() =>
                      updateRoleAction({
                        teamId: currentTeam.teamId,
                        membershipId: member.membershipId,
                        role: role as 'editor' | 'viewer',
                      }),
                    )
                  }
                  onRemove={() =>
                    void runTeamAction(() =>
                      removeMemberAction({
                        teamId: currentTeam.teamId,
                        membershipId: member.membershipId,
                      }),
                    )
                  }
                />
              ))
            )}
          </ul>
        </div>
      </section>

      {!isOwner && (
        <p className="wl-page-note-actions">
          <button
            type="button"
            onClick={() =>
              void runTeamAction(async () => {
                await leaveTeamAction({ teamId: currentTeam.teamId });
                window.location.href = routes.StudioRoute.to;
              })
            }
          >
            退出该团队
          </button>
          <Link to={routes.StudioRoute.to}>← 回工作台</Link>
        </p>
      )}
    </div>
  );
}

function MemberRow({
  member,
  isSelf,
  isOwner,
  onChangeRole,
  onRemove,
}: {
  member: TeamMemberRow;
  isSelf: boolean;
  isOwner: boolean;
  onChangeRole: (role: string) => void;
  onRemove: () => void;
}) {
  const isTeamOwner = member.role === TeamRole.Owner;

  return (
    <li className="wl-member-row">
      <div className="wl-member-id">
        <strong>{displayName(member)}{isSelf && <small>（你）</small>}</strong>
        <span>加入于 {formatTime(member.joinedAt)}</span>
      </div>
      <span className={`wl-badge ${member.role === 'viewer' ? 'wl-badge-pending' : member.role === 'owner' ? 'wl-badge-done' : 'wl-badge-info'}`}>
        {roleLabel(member.role)}
      </span>
      <div className="wl-member-actions">
        {isOwner && !isTeamOwner && !isSelf && (
          <>
            <select value={member.role} aria-label={`${displayName(member)} 的角色`} onChange={(event) => onChangeRole(event.target.value)}>
              <option value={TeamRole.Editor}>编辑者</option>
              <option value={TeamRole.Viewer}>只读成员</option>
            </select>
            <button type="button" onClick={onRemove}>移除</button>
          </>
        )}
        {isOwner && isTeamOwner && <span>团队所有者</span>}
        {!isOwner && <span aria-hidden="true">—</span>}
      </div>
    </li>
  );
}
