'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, ledgerApi } from '@/lib/api';
import type { LedgerBalance, LedgerEntry, LedgerEntryType } from '@/lib/types';

export const LEDGER_TYPE_LABELS: Record<LedgerEntryType, string> = {
  earn_task: '任务奖励',
  spend_blindbox: '盲盒兑换',
  freeze: '积分冻结',
  unfreeze: '积分解冻',
  reverse: '冲正',
  admin_adjust: '后台调整',
  gdpr_reversal: 'GDPR 冲正',
};

const STATUS_LABELS: Record<string, string> = {
  available: '可用',
  frozen: '冻结中',
  reversed: '已冲正',
};

interface LedgerPanelProps {
  pageSize?: number;
  title?: string;
}

/** 可复用积分账本面板：余额三态 + 类型筛选 + 流水分页，数据全部来自真实 API */
export default function LedgerPanel({ pageSize = 20, title = '积分明细' }: LedgerPanelProps) {
  const [balance, setBalance] = useState<LedgerBalance | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [entryType, setEntryType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [nextBalance, list] = await Promise.all([
        ledgerApi.getBalance(),
        ledgerApi.listEntries({ page, pageSize, entry_type: entryType || undefined }),
      ]);
      setBalance(nextBalance);
      setEntries(list.items);
      setPage(list.pageMeta.page);
      setTotalPages(list.pageMeta.totalPages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '积分账本加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, entryType]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section id="ledger" className="quest-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink-900">{title}</h2>
        <select
          value={entryType}
          onChange={(event) => {
            setEntryType(event.target.value);
            setPage(1);
          }}
          aria-label="筛选流水类型"
          className="h-9 rounded-md border border-line bg-surface px-3 text-sm text-ink-600 outline-none focus:border-brand-500"
        >
          <option value="">全部类型</option>
          {(Object.keys(LEDGER_TYPE_LABELS) as LedgerEntryType[]).map((type) => (
            <option key={type} value={type}>
              {LEDGER_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-4 text-center">
        <div className="rounded-md bg-brand-50 py-4">
          <p className="font-num text-2xl font-heavy text-brand-600">
            {balance?.available_points ?? '—'}
          </p>
          <p className="mt-1 text-xs text-ink-600">可用积分</p>
        </div>
        <div className="rounded-md bg-surface-subtle py-4">
          <p className="font-num text-2xl font-heavy text-ink-900">
            {balance?.frozen_points ?? '—'}
          </p>
          <p className="mt-1 text-xs text-ink-600">冻结积分</p>
        </div>
        <div className="rounded-md bg-accent-50 py-4">
          <p className="font-num text-2xl font-heavy text-accent-600">
            {balance?.total_points ?? '—'}
          </p>
          <p className="mt-1 text-xs text-ink-600">累计积分</p>
        </div>
      </div>

      {error ? (
        <div className="mt-5 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
          <button type="button" onClick={() => void load()} className="ml-2 underline">
            重试
          </button>
        </div>
      ) : loading ? (
        <p className="mt-5 text-sm text-ink-400">加载流水中…</p>
      ) : entries.length === 0 ? (
        <p className="mt-5 rounded-md bg-surface-subtle p-4 text-sm text-ink-600">
          暂无积分流水，完成任务即可开始赚取积分。
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-line">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink-900">
                  {LEDGER_TYPE_LABELS[entry.entry_type] ?? entry.entry_type}
                  <span className="ml-2 text-xs font-normal text-ink-400">
                    {STATUS_LABELS[entry.status] ?? entry.status}
                  </span>
                </p>
                <p className="truncate text-xs text-ink-400">
                  {entry.reference}
                  {entry.memo ? ` · ${entry.memo}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={`font-num text-sm font-bold ${
                    entry.amount >= 0 ? 'text-success' : 'text-brand-600'
                  }`}
                >
                  {entry.amount >= 0 ? '+' : ''}
                  {entry.amount}
                </p>
                <p className="font-num text-xs text-ink-400">余额 {entry.balance_after}</p>
                <p className="text-[11px] text-ink-400">
                  {new Date(entry.created_at).toLocaleString()}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!error && totalPages > 1 && (
        <div className="mt-5 flex items-center justify-center gap-4 text-sm">
          <button
            type="button"
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            disabled={page <= 1 || loading}
            className="rounded-md border border-line px-3 py-1.5 text-ink-600 disabled:opacity-40"
          >
            上一页
          </button>
          <span className="font-num text-ink-600">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            disabled={page >= totalPages || loading}
            className="rounded-md border border-line px-3 py-1.5 text-ink-600 disabled:opacity-40"
          >
            下一页
          </button>
        </div>
      )}
    </section>
  );
}
