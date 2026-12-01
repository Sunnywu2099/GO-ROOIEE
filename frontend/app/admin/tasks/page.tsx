'use client';

import { useCallback, useEffect, useState } from 'react';
import DataTable, { actionButtonClass, inputClass, Pager, StatusChip, type Column } from '@/components/admin/DataTable';
import { ApiError, adminApi, newIdempotencyKey } from '@/lib/api';
import type { AdminTask, TaskStatus } from '@/lib/types';

const STATUSES: TaskStatus[] = [
  'draft',
  'pending_review',
  'open',
  'in_progress',
  'completed',
  'rejected',
  'cancelled',
];

export default function AdminTasksPage() {
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await adminApi.listTasks({
        page,
        pageSize: 20,
        status: status || undefined,
      });
      setTasks(result.items);
      setPage(result.pageMeta.page);
      setTotalPages(result.pageMeta.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '任务列表加载失败');
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (task: AdminTask, body: { status?: TaskStatus; featured?: boolean }) => {
    setNotice('');
    try {
      const updated = await adminApi.patchTask(task.id, body, newIdempotencyKey());
      setNotice(`任务 #${updated.id} 已更新`);
      await load();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : '操作失败');
    }
  };

  const columns: Column<AdminTask>[] = [
    { key: 'id', label: 'ID', className: 'w-16 font-num' },
    { key: 'title', label: '标题', className: 'min-w-48' },
    { key: 'status', label: '状态', render: (row) => <StatusChip value={row.status} /> },
    { key: 'reward_points', label: '积分', className: 'font-num' },
    { key: 'creator_id', label: '发布者', className: 'font-num' },
    {
      key: 'featured',
      label: '推荐',
      render: (row) => (
        <button
          type="button"
          onClick={() => void patch(row, { featured: !row.featured })}
          className={actionButtonClass}
        >
          {row.featured ? '取消推荐' : '设为推荐'}
        </button>
      ),
    },
    {
      key: 'actions',
      label: '操作',
      render: (row) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void patch(row, { status: 'open' })}
            disabled={row.status === 'open'}
            className={actionButtonClass}
          >
            上架
          </button>
          <button
            type="button"
            onClick={() => void patch(row, { status: 'cancelled' })}
            disabled={row.status === 'cancelled'}
            className={actionButtonClass}
          >
            下架
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="quest-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink-900">任务管理</h2>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="状态筛选"
          className={`${inputClass} w-44`}
        >
          <option value="">全部状态</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>

      {notice && <p className="mb-3 rounded-md bg-brand-50 px-3 py-2 text-xs text-brand-600">{notice}</p>}
      {error && (
        <div className="mb-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
          <button type="button" onClick={() => void load()} className="ml-2 underline">
            重试
          </button>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={tasks}
        rowKey={(row) => row.id}
        emptyText={loading ? '加载中…' : '暂无任务'}
      />
      <Pager page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
