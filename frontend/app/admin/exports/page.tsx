'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import DataTable, {
  actionButtonClass,
  inputClass,
  Pager,
  StatusChip,
  type Column,
} from '@/components/admin/DataTable';
import { ApiError, adminApi, newIdempotencyKey } from '@/lib/api';
import { getAccessToken } from '@/lib/auth';
import type { AuditLog, ExportJob, ExportResource } from '@/lib/types';

const RESOURCES: ExportResource[] = ['tasks', 'users', 'ledger', 'verifications'];
const RESOURCE_LABELS: Record<ExportResource, string> = {
  tasks: '任务',
  users: '用户',
  ledger: '积分流水',
  verifications: '审核记录',
};

interface JobView extends ExportJob {
  error?: string;
}

interface LogFilters {
  action: string;
  actor_id: string;
  from: string;
  to: string;
}

const EMPTY_FILTERS: LogFilters = { action: '', actor_id: '', from: '', to: '' };

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export default function AdminExportsPage() {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const [jobs, setJobs] = useState<JobView[]>([]);
  const [exportError, setExportError] = useState('');

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [filters, setFilters] = useState<LogFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logsError, setLogsError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    setLogsError('');
    try {
      const result = await adminApi.auditLogs({
        page,
        pageSize: 20,
        action: filters.action || undefined,
        actor_id: filters.actor_id ? Number(filters.actor_id) : undefined,
        from: toIso(filters.from),
        to: toIso(filters.to),
      });
      setLogs(result.items);
      setPage(result.pageMeta.page);
      setTotalPages(result.pageMeta.totalPages);
    } catch (err) {
      setLogsError(err instanceof ApiError ? err.message : '审计日志加载失败');
    } finally {
      setLoadingLogs(false);
    }
  }, [page, filters]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const pollJob = useCallback(async (jobId: string) => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const next = await adminApi.getExport(jobId);
        if (!mounted.current) return;
        setJobs((previous) =>
          previous.map((job) => (job.job_id === jobId ? { ...job, ...next } : job)),
        );
        if (!['pending', 'running', 'queued'].includes(next.status)) return;
      } catch (err) {
        if (!mounted.current) return;
        setJobs((previous) =>
          previous.map((job) =>
            job.job_id === jobId
              ? { ...job, error: err instanceof ApiError ? err.message : '状态查询失败' }
              : job,
          ),
        );
        return;
      }
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
    }
  }, []);

  const startExport = async (resource: ExportResource) => {
    setExportError('');
    try {
      const job = await adminApi.createExport({ resource }, newIdempotencyKey());
      setJobs((previous) => [job, ...previous]);
      void pollJob(job.job_id);
    } catch (err) {
      setExportError(err instanceof ApiError ? err.message : '导出任务创建失败');
    }
  };

  const download = async (job: JobView) => {
    if (!job.download_url) return;
    setExportError('');
    try {
      const token = getAccessToken();
      const response = await fetch(job.download_url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error(`下载失败（${response.status}）`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `${job.job_id}.csv`;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : '下载失败');
    }
  };

  const logColumns: Column<AuditLog>[] = [
    { key: 'id', label: 'ID', className: 'w-14 font-num' },
    {
      key: 'created_at',
      label: '时间',
      className: 'whitespace-nowrap',
      render: (row) => new Date(row.created_at).toLocaleString(),
    },
    {
      key: 'actor_id',
      label: '操作者',
      className: 'font-num',
      render: (row) => `${row.actor_type} · ${row.actor_id ?? '—'}`,
    },
    { key: 'action', label: '动作', className: 'font-num' },
    {
      key: 'resource',
      label: '资源',
      render: (row) => `${row.resource_type ?? '—'}:${row.resource_id ?? '—'}`,
    },
    {
      key: 'after_state',
      label: '变更后',
      className: 'max-w-64',
      render: (row) => (
        <span className="block truncate font-num text-xs text-ink-600">
          {row.after_state ? JSON.stringify(row.after_state) : '—'}
        </span>
      ),
    },
    {
      key: 'request_id',
      label: 'Request ID',
      className: 'font-num',
      render: (row) => row.request_id ?? '—',
    },
  ];

  return (
    <div className="space-y-5">
      <section className="quest-card p-5">
        <h2 className="text-base font-bold text-ink-900">数据导出</h2>
        <p className="mt-1 text-xs text-ink-600">
          发起导出后轮询任务状态，就绪后可按 CSV 下载（携带当前登录态）。
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {RESOURCES.map((resource) => (
            <button
              key={resource}
              type="button"
              onClick={() => void startExport(resource)}
              className={actionButtonClass}
            >
              + 导出{RESOURCE_LABELS[resource]}
            </button>
          ))}
        </div>
        {exportError && (
          <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {exportError}
          </p>
        )}
        {jobs.length > 0 && (
          <div className="mt-4 divide-y divide-line rounded-md border border-line">
            {jobs.map((job) => (
              <div key={job.job_id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-num text-xs font-bold text-ink-900">{job.job_id}</p>
                  <p className="text-xs text-ink-400">
                    {RESOURCE_LABELS[job.resource as ExportResource] ?? job.resource}
                    {job.error ? ` · ${job.error}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusChip value={job.status} />
                  {job.download_url ? (
                    <button
                      type="button"
                      onClick={() => void download(job)}
                      className={actionButtonClass}
                    >
                      下载 CSV
                    </button>
                  ) : (
                    <span className="text-xs text-ink-400">处理中…</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="quest-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink-900">审计日志</h2>
          <div className="flex flex-wrap gap-2">
            <input
              value={filters.action}
              onChange={(event) => {
                setFilters({ ...filters, action: event.target.value });
                setPage(1);
              }}
              placeholder="动作，如 task.update"
              aria-label="按动作检索"
              className={`${inputClass} w-44`}
            />
            <input
              value={filters.actor_id}
              onChange={(event) => {
                setFilters({ ...filters, actor_id: event.target.value });
                setPage(1);
              }}
              placeholder="操作者 ID"
              aria-label="按操作者检索"
              className={`${inputClass} w-28`}
            />
            <input
              type="date"
              value={filters.from}
              onChange={(event) => {
                setFilters({ ...filters, from: event.target.value });
                setPage(1);
              }}
              aria-label="起始日期"
              className={`${inputClass} w-36`}
            />
            <input
              type="date"
              value={filters.to}
              onChange={(event) => {
                setFilters({ ...filters, to: event.target.value });
                setPage(1);
              }}
              aria-label="结束日期"
              className={`${inputClass} w-36`}
            />
            <button
              type="button"
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                setPage(1);
              }}
              className={actionButtonClass}
            >
              重置
            </button>
          </div>
        </div>

        {logsError ? (
          <div className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {logsError}
            <button type="button" onClick={() => void loadLogs()} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <DataTable
            columns={logColumns}
            rows={logs}
            rowKey={(row) => row.id}
            emptyText={loadingLogs ? '加载中…' : '暂无审计日志'}
          />
        )}
        <Pager page={page} totalPages={totalPages} onChange={setPage} />
      </section>
    </div>
  );
}
