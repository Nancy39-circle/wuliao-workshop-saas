// M6 团队管理页：成员列表（邮箱/角色/加入时间）、owner 添加成员/改角色/移除、
// 非 owner 只读；席位用量与套餐档位展示；升级入口指向 /pricing。
import { useState } from 'react';
import { ArrowLeft, LoaderCircle, LogOut, UserPlus, Users } from 'lucide-react';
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

import { Alert, AlertDescription } from '../client/components/ui/alert';
import { Button } from '../client/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../client/components/ui/card';
import { Input } from '../client/components/ui/input';
import { Label } from '../client/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../client/components/ui/select';
import { Separator } from '../client/components/ui/separator';
import { PLAN_LABELS, TeamPlanTier } from './quota';
import { ROLE_LABELS, TeamRole, type TeamRole as TeamRoleType } from './roles';
import { useCurrentTeam } from './useCurrentTeam';

type TeamMemberRow = {
  membershipId: string;
  userId: string;
  email: string | null;
  username: string | null;
  role: string;
  joinedAt: string;
};

const ROLE_BADGE_CLASS: Record<string, string> = {
  owner: 'bg-violet-50 text-violet-700',
  editor: 'bg-sky-50 text-sky-700',
  viewer: 'bg-slate-100 text-slate-600',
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
  const { teams, currentTeam, setCurrentTeam, isLoading: isTeamsLoading } = useCurrentTeam();
  const [actionError, setActionError] = useState('');

  const { data: members, isLoading: isMembersLoading, refetch: refetchMembers } =
    useQuery(getTeamMembers, currentTeam ? { teamId: currentTeam.teamId } : undefined);

  const addMemberAction = useAction(addTeamMember);
  const updateRoleAction = useAction(updateTeamMemberRole);
  const removeMemberAction = useAction(removeTeamMember);
  const leaveTeamAction = useAction(leaveTeam);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<string>(TeamRole.Viewer);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  if (isTeamsLoading) {
    return (
      <div className='text-muted-foreground flex items-center gap-2 py-16 text-sm'>
        <LoaderCircle className='h-4 w-4 animate-spin' />
        正在加载团队…
      </div>
    );
  }

  if (!currentTeam) {
    return (
      <div className='py-10 lg:mt-10'>
        <div className='mx-auto max-w-3xl px-6 lg:px-8'>
          <Alert>
            <AlertDescription>还没有可用团队，请刷新页面或重新登录。</AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className='py-10 lg:mt-10'>
      <div className='mx-auto max-w-5xl space-y-6 px-6 lg:px-8'>
        <div className='space-y-3'>
          <Button asChild variant='ghost' size='sm' className='text-muted-foreground -ml-2'>
            <a href={routes.StudioRoute.to}>
              <ArrowLeft className='mr-1 h-4 w-4' />
              返回工作台
            </a>
          </Button>
          <div className='flex flex-wrap items-center gap-3'>
            <h1 className='text-foreground text-4xl font-bold tracking-tight sm:text-5xl'>
              团队管理
            </h1>
            <span className='inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700'>
              {PLAN_LABELS[(quota?.planTier ?? TeamPlanTier.Free) as TeamPlanTier]} 档
            </span>
          </div>
          <p className='text-muted-foreground mt-3 max-w-3xl text-base leading-7 sm:text-lg'>
            团队是数据隔离边界：草稿、导出历史与产物仅团队成员可见。
            {isOwner ? '你是所有者，可以管理成员与角色。' : '你是团队成员，以下为只读视图。'}
          </p>
        </div>

        {actionError && (
          <Alert variant='destructive'>
            <AlertDescription>{actionError}</AlertDescription>
          </Alert>
        )}

        <Card className='border-border/70 bg-card/80 overflow-hidden shadow-lg backdrop-blur'>
          <CardHeader className='pb-4'>
            <CardTitle className='flex items-center gap-2'>
              <Users className='h-4 w-4' />
              {currentTeam.name}
            </CardTitle>
            <CardDescription>
              席位 {quota?.usage.seats ?? 0}/{quota?.limits.seats ?? '-'} ·
              草稿 {quota?.usage.drafts ?? 0}/{quota?.limits.drafts ?? '-'} ·
              本月导出 {quota?.usage.monthlyExports ?? 0}/{quota?.limits.monthlyExports ?? '-'}
              {quota?.planTier === TeamPlanTier.Free && (
                <>
                  {' · '}
                  <a className='text-primary underline underline-offset-2' href={routes.PricingPageRoute.to}>
                    升级 Pro
                  </a>
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            {teams.length > 1 && (
              <div className='flex flex-wrap items-center gap-2 text-sm'>
                <span className='text-muted-foreground'>切换团队：</span>
                {teams.map((team) => (
                  <Button
                    key={team.teamId}
                    size='sm'
                    variant={team.teamId === currentTeam.teamId ? 'default' : 'outline'}
                    onClick={() => setCurrentTeam(team.teamId)}
                  >
                    {team.name}
                  </Button>
                ))}
              </div>
            )}

            {isOwner && (
              <>
                <Separator />
                <div className='grid gap-3 md:grid-cols-[1fr_180px_auto] md:items-end'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='invite-email'>添加成员（对方需已注册）</Label>
                    <Input
                      id='invite-email'
                      type='email'
                      placeholder='member@example.com'
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label>角色</Label>
                    <Select value={inviteRole} onValueChange={setInviteRole}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={TeamRole.Editor}>编辑者：可编辑草稿并导出</SelectItem>
                        <SelectItem value={TeamRole.Viewer}>只读成员：仅可查看与下载</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button disabled={isSubmitting || !inviteEmail.trim()} onClick={() => void handleInvite()}>
                    {isSubmitting ? (
                      <LoaderCircle className='mr-2 h-4 w-4 animate-spin' />
                    ) : (
                      <UserPlus className='mr-2 h-4 w-4' />
                    )}
                    添加
                  </Button>
                </div>
              </>
            )}

            <div className='divide-y divide-border rounded-lg border'>
              {isMembersLoading ? (
                <div className='text-muted-foreground flex items-center gap-2 px-4 py-6 text-sm'>
                  <LoaderCircle className='h-4 w-4 animate-spin' />
                  正在加载成员…
                </div>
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
            </div>
          </CardContent>
        </Card>

        {!isOwner && (
          <div className='flex justify-end'>
            <Button
              variant='outline'
              onClick={() =>
                void runTeamAction(async () => {
                  await leaveTeamAction({ teamId: currentTeam.teamId });
                  window.location.href = routes.StudioRoute.to;
                })
              }
            >
              <LogOut className='mr-2 h-4 w-4' />
              退出该团队
            </Button>
          </div>
        )}
      </div>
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
    <div className='grid gap-3 px-4 py-3 md:grid-cols-[1.4fr_1fr_1fr] md:items-center'>
      <div className='min-w-0'>
        <p className='truncate text-sm font-medium'>
          {displayName(member)}
          {isSelf && <span className='text-muted-foreground ml-1 text-xs'>（你）</span>}
        </p>
        <p className='text-muted-foreground text-xs'>加入于 {formatTime(member.joinedAt)}</p>
      </div>
      <div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
            ROLE_BADGE_CLASS[member.role] ?? 'bg-slate-100 text-slate-600'
          }`}
        >
          {roleLabel(member.role)}
        </span>
      </div>
      <div className='flex items-center gap-2 md:justify-end'>
        {isOwner && !isTeamOwner && !isSelf && (
          <>
            <Select
              value={member.role}
              onValueChange={(value) => onChangeRole(value)}
            >
              <SelectTrigger className='h-8 w-[130px]'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TeamRole.Editor}>编辑者</SelectItem>
                <SelectItem value={TeamRole.Viewer}>只读成员</SelectItem>
              </SelectContent>
            </Select>
            <Button size='sm' variant='outline' onClick={onRemove}>
              移除
            </Button>
          </>
        )}
        {isOwner && isTeamOwner && (
          <span className='text-muted-foreground text-xs'>团队所有者</span>
        )}
        {!isOwner && <span className='text-muted-foreground text-xs'>—</span>}
      </div>
    </div>
  );
}
