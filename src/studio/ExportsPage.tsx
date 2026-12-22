// M5 导出历史页：任务列表（状态轮询）、服务端导出入口、下载与失败重试。
import { useEffect, useState } from 'react';
import { ArrowLeft, Download, FileImage, FileText, LoaderCircle, RefreshCcw } from 'lucide-react';
import {
  getMyExportJobs,
  requestExport,
  retryExportJob,
  useAction,
  useQuery,
} from 'wasp/client/operations';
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
};

const STATUS_LABEL: Record<string, string> = {
  pending: '排队中',
  running: '导出中',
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
  const requestExportAction = useAction(requestExport);
  const retryExportAction = useAction(retryExportJob);
  // 轮询开关：初始轮询到首批数据，之后仅在有 pending/running 任务时每 3 秒刷新
  const [isPolling, setIsPolling] = useState(true);
  const {
    data: jobs,
    isLoading: isJobsLoading,
    refetch: refetchJobs,
  } = useQuery(getMyExportJobs, undefined, {
    refetchInterval: isPolling ? 3000 : false,
  });

  useEffect(() => {
    const active = jobs?.some((job) => job.status === 'pending' || job.status === 'running');
    setIsPolling(active ?? false);
  }, [jobs]);

  const hasActiveJob = jobs?.some((job) => job.status === 'pending' || job.status === 'running') ?? false;

  async function handleRequest(format: 'png' | 'pdf') {
    await requestExportAction({ format });
    await refetchJobs();
  }

  async function handleRetry(jobId: string) {
    await retryExportAction({ jobId });
    await refetchJobs();
  }

  return (
    <div className='py-10 lg:mt-10'>
      <div className='mx-auto max-w-7xl space-y-6 px-6 lg:px-8'>
        <div className='flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'>
          <div className='space-y-3'>
            <Button asChild variant='ghost' size='sm' className='text-muted-foreground -ml-2'>
              <a href={routes.StudioRoute.to}>
                <ArrowLeft className='mr-1 h-4 w-4' />
                返回工作台
              </a>
            </Button>
            <div>
              <h1 className='text-foreground text-4xl font-bold tracking-tight sm:text-5xl'>
                导出历史
              </h1>
              <p className='text-muted-foreground mt-3 max-w-3xl text-base leading-7 sm:text-lg'>
                服务端统一出图：任务可追溯、可重新下载，失败可重试。导出内容为创建时刻的草稿快照。
              </p>
            </div>
          </div>
          <div className='flex flex-wrap gap-3'>
            <Button variant='outline' onClick={() => void handleRequest('png')}>
              <FileImage className='mr-2 h-4 w-4' />
              导出当前草稿 PNG
            </Button>
            <Button onClick={() => void handleRequest('pdf')}>
              <FileText className='mr-2 h-4 w-4' />
              导出当前草稿 PDF
            </Button>
          </div>
        </div>

        <Card className='border-border/70 bg-card/80 overflow-hidden shadow-lg backdrop-blur'>
          <CardHeader className='pb-4'>
            <CardTitle>导出任务</CardTitle>
            <CardDescription>
              {hasActiveJob ? '有任务进行中，列表每 3 秒自动刷新…' : '展示最近 50 条导出记录。'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isJobsLoading ? (
              <div className='text-muted-foreground flex items-center gap-2 py-8 text-sm'>
                <LoaderCircle className='h-4 w-4 animate-spin' />
                正在加载导出历史…
              </div>
            ) : !jobs?.length ? (
              <Alert>
                <AlertDescription>
                  还没有导出记录。回到工作台粘贴名单后，点上方「导出当前草稿」开始。
                </AlertDescription>
              </Alert>
            ) : (
              <div className='divide-y divide-border rounded-lg border'>
                {jobs.map((job) => (
                  <ExportJobRowView key={job.id} job={job} onRetry={handleRetry} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ExportJobRowView({
  job,
  onRetry,
}: {
  job: ExportJobRow;
  onRetry: (jobId: string) => Promise<void>;
}) {
  return (
    <div className='grid gap-3 px-4 py-3 md:grid-cols-[1.6fr_0.7fr_0.9fr_1.1fr] md:items-center'>
      <div className='min-w-0'>
        <p className='truncate text-sm font-medium'>{job.title}</p>
        <p className='text-muted-foreground text-xs'>{formatTime(job.createdAt)}</p>
      </div>
      <div className='text-muted-foreground text-sm uppercase'>{job.format}</div>
      <div>
        <span
          className={
            job.status === 'done'
              ? 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700'
              : job.status === 'failed'
                ? 'inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700'
                : 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600'
          }
        >
          {(job.status === 'pending' || job.status === 'running') && (
            <LoaderCircle className='h-3 w-3 animate-spin' />
          )}
          {STATUS_LABEL[job.status] || job.status}
          {job.pageCount != null && job.status === 'done' ? ` · ${job.pageCount} 页` : ''}
        </span>
        {job.status === 'failed' && job.error && (
          <p className='text-muted-foreground mt-1 line-clamp-2 text-xs' title={job.error}>
            {job.error}
          </p>
        )}
      </div>
      <div className='flex items-center gap-2 md:justify-end'>
        {job.status === 'done' && job.fileName && (
          <Button asChild size='sm' variant='outline'>
            <a href={`/api/exports/${job.id}/download`} download={downloadName(job)}>
              <Download className='mr-1 h-3.5 w-3.5' />
              下载
            </a>
          </Button>
        )}
        {job.status === 'failed' && (
          <Button size='sm' variant='outline' onClick={() => void onRetry(job.id)}>
            <RefreshCcw className='mr-1 h-3.5 w-3.5' />
            重试
          </Button>
        )}
        {job.status !== 'done' && job.status !== 'failed' && (
          <span className='text-muted-foreground text-xs'>处理中，无需操作</span>
        )}
      </div>
    </div>
  );
}
