'use client';

import { useCallback, useEffect, useState } from 'react';
import DataTable, {
  actionButtonClass,
  inputClass,
  Pager,
  StatusChip,
  type Column,
} from '@/components/admin/DataTable';
import { ApiError, adminApi, newIdempotencyKey } from '@/lib/api';
import type { AdminUser, UserRole } from '@/lib/types';

const STATUSES = ['pending_verification', 'active', 'suspended', 'anonymized'];
const ROLES: UserRole[] = ['user', 'reviewer', 'admin'];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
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
      const result = await adminApi.listUsers({
        page,
        pageSize: 20,
        status: status || undefined,
      });
      setUsers(result.items);
      setPage(result.pageMeta.page);
      setTotalPages(result.pageMeta.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '用户列表加载失败');
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (user: AdminUser, body: { status?: 'active' | 'suspended'; role?: UserRole }) => {
    setNotice('');
    try {
      const updated = await adminApi.patchUser(user.id, body, newIdempotencyKey());
      setNotice(`用户 #${updated.id} 已更新`);
      await load();
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : '操作失败');
    }
  };

  const columns: Column<AdminUser>[] = [
    { key: 'id', label: 'ID', className: 'w-16 font-num' },
    { key: 'email', label: '邮箱', className: 'min-w-48' },
    { key: 'status', label: '状态', render: (row) => <StatusChip value={row.status} /> },
    {
      key: 'role',
      label: '角色',
      render: (row) => (
        <select
          value={row.role}
          onChange={(event) => void patch(row, { role: event.target.value as UserRole })}
          aria-label={`修改用户 ${row.id} 角色`}
          className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-ink-900 outline-none focus:border-brand-500"
        >
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
      ),
    },
    { key: 'available_points', label: '可用积分', className: 'font-num' },
    { key: 'frozen_points', label: '冻结积分', className: 'font-num' },
    {
      key: 'actions',
      label: '操作',
      render: (row) => (
        <button
          type="button"
          onClick={() =>
            void patch(row, { status: row.status === 'suspended' ? 'active' : 'suspended' })
          }
          disabled={row.status !== 'active' && row.status !== 'suspended'}
          className={actionButtonClass}
        >
          {row.status === 'suspended' ? '解封' : '封禁'}
        </button>
      ),
    },
  ];

  return (
    <div className="quest-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-ink-900">用户管理</h2>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          aria-label="用户状态筛选"
          className={`${inputClass} w-52`}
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
        rows={users}
        rowKey={(row) => row.id}
        emptyText={loading ? '加载中…' : '暂无用户'}
      />
      <Pager page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
