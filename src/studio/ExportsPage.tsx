// M5 导出历史页（M6 团队化 · 前端一体化改版）：团队维度任务列表（状态轮询）、下载与失败重试。
// 只读成员不能重试；主导出入口在工作台（先保存最新草稿再入队），本页提供回工作台入口。
// 团队上下文复用 App 外层 context：顶栏切换团队即时生效，不再整页刷新。
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useOutletContext } from 'react-router';
import { Download, RefreshCcw } from 'lucide-react';
import { getMyExportJobs, retryExportJob, useAction, useQuery } from 'wasp/client/operations';
import { api } from 'wasp/client/api';
import { routes } from 'wasp/client/router';

import { TeamRole } from '../teams/roles';
import { TeamPlanTier } from '../teams/quota';
import type { ProductTeamContext } from '../teams/useCurrentTeam';

type ExportJobRow = {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  format: string;
  status: string;
  attempts: number;
  pageCount: number | null;
  fileName: string | null;
  error: string | null;
  triggeredBy: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  pending: '排队中',
  running: '生成中',
  done: '已完成',
  failed: '失败',
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN', { hour12: false });
}

function downloadExt(fileName: string | null): string {
  if (!fileName) return 'png';
  return fileName.slice(fileName.lastIndexOf('.') + 1);
}

function downloadName(job: ExportJobRow): string {
  return `${job.title}-${job.format}.${downloadExt(job.fileName)}`;
}

export function ExportsPage() {
  const { currentTeam } = useOutletContext<ProductTeamContext>();
  const isViewer = currentTeam?.role === TeamRole.Viewer;
  const retryExportAction = useAction(retryExportJob);
  const [downloadError, setDownloadError] = useState('');
  // 轮询开关：初始轮询到首批数据，之后仅在有排队中/生成中任务时每 3 秒刷新
  const [isPolling, setIsPolling] = useState(true);
  const {
    data: jobs,
    isLoading: isJobsLoading,
    isError: isJobsError,
    refetch: refetchJobs,
  } = useQuery(
    getMyExportJobs,
    currentTeam ? { teamId: currentTeam.teamId } : undefined,
    {
      // currentTeam 未就绪时停轮询，避免以空参数打接口（400 噪音）
      refetchInterval: isPolling && currentTeam ? 3000 : false,
    },
  );

  useEffect(() => {
    const active = jobs?.some((job) => job.status === 'pending' || job.status === 'running');
    setIsPolling(active ?? false);
  }, [jobs]);

  const hasActiveJob = jobs?.some((job) => job.status === 'pending' || job.status === 'running') ?? false;

  async function handleRetry(jobId: string) {
    await retryExportAction({ jobId });
    await refetchJobs();
  }

  // Wasp 0.26 自定义 api route 认证走 Authorization: Bearer（非 cookie），
  // 浏览器裸 <a href> 不会带头（dev 下走 3000 还会被 vite SPA fallback 吞掉），
  // 故经带鉴权的 api 客户端取 blob 后触发下载（M6 修复 M5 遗留）
  async function handleDownload(job: ExportJobRow) {
    setDownloadError('');
    try {
      const response = await api.get(`/api/exports/${job.id}/download`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = downloadName(job);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : '下载失败，请稍后重试';
      setDownloadError(message);
    }
  }

  return (
    <div className="wl-page" aria-label="导出历史">
      <header className="wl-page-head">
        <h1>导出历史</h1>
        <p>
          {currentTeam
            ? `团队「${currentTeam.name}」的服务端导出：任务可追溯、可重新下载，失败可重试。导出内容为创建时刻的草稿快照。`
            : '服务端导出：任务可追溯、可重新下载，失败可重试。导出内容为创建时刻的草稿快照。'}
        </p>
        {currentTeam && (
          <p className="wl-page-meta">
            本月导出 {currentTeam.quota.usage.monthlyExports}/{currentTeam.quota.limits.monthlyExports}
            （{currentTeam.quota.planTier === TeamPlanTier.Pro ? 'Pro' : 'Free'} 档）
            {currentTeam.quota.planTier === TeamPlanTier.Free && (
              <> · <a href={routes.PricingPageRoute.to}>升级 Pro</a></>
            )}
          </p>
        )}
        <p>
          <Link to={routes.StudioRoute.to}>← 回工作台发起导出</Link>
          （会先保存当前编辑，再提交该版本的导出）
        </p>
      </header>

      {isViewer && <p className="wl-page-note">你是该团队的只读成员，不能发起导出或重试。</p>}
      {downloadError && <p className="wl-page-error" role="alert">下载失败：{downloadError}</p>}

      <section className="wl-panel" aria-label="导出任务">
        <div className="wl-panel-head">
          <h2>导出任务</h2>
          <span>{hasActiveJob ? '有任务进行中，列表每 3 秒自动刷新…' : '展示最近 50 条导出记录。'}</span>
        </div>
        <div className="wl-panel-body">
          {isJobsError ? (
            <div className="wl-state wl-state-error" role="alert">
              暂时无法加载导出历史。 <button type="button" onClick={() => void refetchJobs()}>重试</button>
            </div>
          ) : isJobsLoading ? (
            <p className="wl-state" role="status">正在加载导出历史…</p>
          ) : !jobs?.length ? (
            <p className="wl-state">还没有导出记录。回工作台粘贴名单后，点「导出 PDF」开始。</p>
          ) : (
            <ul className="wl-job-list">
              {jobs.map((job) => (
                <li key={job.id} className="wl-job-row">
                  <div className="wl-job-title">
                    <strong>{job.title}</strong>
                    <span>{formatTime(job.createdAt)}</span>
                  </div>
                  <span className="wl-job-format">{job.format}</span>
                  <span
                    className={`wl-badge ${
                      job.status === 'done' ? 'wl-badge-done' : job.status === 'failed' ? 'wl-badge-failed' : 'wl-badge-pending'
                    }`}
                  >
                    {STATUS_LABEL[job.status] || job.status}
                    {job.pageCount != null && job.status === 'done' ? ` · ${job.pageCount} 页` : ''}
                  </span>
                  <span className="wl-job-owner" title={job.triggeredBy ?? undefined}>{job.triggeredBy ?? '—'}</span>
                  <div className="wl-job-actions">
                    {job.status === 'done' && job.fileName && (
                      <button
                        type="button"
                        data-download-job={job.id}
                        onClick={() => void handleDownload(job)}
                      >
                        <Download aria-hidden="true" size={13} /> 下载
                      </button>
                    )}
                    {job.status === 'failed' && (
                      <button
                        type="button"
                        disabled={isViewer}
                        title={isViewer ? '只读成员不能重试' : undefined}
                        onClick={() => void handleRetry(job.id)}
                      >
                        <RefreshCcw aria-hidden="true" size={13} /> 重试
                      </button>
                    )}
                    {job.status !== 'done' && job.status !== 'failed' && <span className="wl-job-wait">处理中，无需操作</span>}
                  </div>
                  {job.status === 'failed' && job.error && <p className="wl-job-error" title={job.error}>{job.error}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
