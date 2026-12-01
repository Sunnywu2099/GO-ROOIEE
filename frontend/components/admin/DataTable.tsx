'use client';

import type { ReactNode } from 'react';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  emptyText?: string;
}

/** 后台通用密集表格：列定义驱动，单元格可自定义渲染 */
export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyText = '暂无数据',
}: DataTableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-md border border-line">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-surface-subtle">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`whitespace-nowrap px-3 py-2.5 text-xs font-bold text-ink-600 ${column.className ?? ''}`}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-10 text-center text-ink-400">
                {emptyText}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="transition hover:bg-surface-subtle">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-2.5 align-middle ${column.className ?? ''}`}
                  >
                    {column.render
                      ? column.render(row)
                      : String((row as Record<string, unknown>)[column.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface PagerProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export function Pager({ page, totalPages, onChange }: PagerProps) {
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-xs text-ink-600">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        className="rounded-md border border-line px-3 py-1.5 disabled:opacity-40"
      >
        上一页
      </button>
      <span className="font-num">
        {page} / {Math.max(totalPages, 1)}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        className="rounded-md border border-line px-3 py-1.5 disabled:opacity-40"
      >
        下一页
      </button>
    </div>
  );
}

/** 后台表单控件统一样式 */
export const inputClass =
  'h-9 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500';

/** 操作按钮样式 */
export const actionButtonClass =
  'rounded-md border border-line px-2.5 py-1.5 text-xs font-bold text-ink-600 transition hover:border-brand-500 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40';

/** 状态徽标 */
export function StatusChip({ value }: { value: string }) {
  const tone =
    value === 'open' || value === 'active' || value === 'ready' || value === 'available'
      ? 'bg-success/10 text-success'
      : value === 'suspended' || value === 'rejected' || value === 'failed'
        ? 'bg-danger/10 text-danger'
        : value === 'completed' || value === 'approved'
          ? 'bg-info/10 text-info'
          : 'bg-surface-subtle text-ink-600';
  return <span className={`quest-chip border-0 ${tone}`}>{value}</span>;
}
