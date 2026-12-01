'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { inputClass } from '@/components/admin/DataTable';
import { ApiError, adminApi, ledgerApi, newIdempotencyKey } from '@/lib/api';
import type { LedgerAdjustResult, LedgerReconcile } from '@/lib/types';

export default function AdminPointsPage() {
  const [reconcile, setReconcile] = useState<LedgerReconcile | null>(null);
  const [reconcileError, setReconcileError] = useState('');
  const [userId, setUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LedgerAdjustResult | null>(null);

  const loadReconcile = useCallback(async () => {
    setReconcileError('');
    try {
      setReconcile(await ledgerApi.reconcile());
    } catch (err) {
      setReconcileError(err instanceof ApiError ? err.message : '余额对账加载失败');
    }
  }, []);

  useEffect(() => {
    void loadReconcile();
  }, [loadReconcile]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    setResult(null);

    const targetUserId = Number(userId);
    const points = Number(amount);
    const note = reason.trim();
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      setFormError('请输入有效的用户 ID');
      return;
    }
    if (!Number.isInteger(points) || points === 0) {
      setFormError('积分调整量必须为非零整数（负数表示扣减）');
      return;
    }
    if (note.length < 5) {
      setFormError('调整原因至少 5 个字符');
      return;
    }

    setSubmitting(true);
    try {
      const adjusted = await adminApi.adjustLedger(
        { user_id: targetUserId, amount: points, reason: note },
        newIdempotencyKey(),
      );
      setResult(adjusted);
      setAmount('');
      setReason('');
      void loadReconcile();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : '积分调整失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="quest-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-900">积分余额总览（对账）</h2>
          <button
            type="button"
            onClick={() => void loadReconcile()}
            className="rounded-md border border-line px-3 py-1.5 text-xs text-ink-600 hover:border-brand-500"
          >
            刷新
          </button>
        </div>
        {reconcileError ? (
          <div className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {reconcileError}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-md bg-brand-50 p-4">
              <p className="font-num text-xl font-heavy text-brand-600">{reconcile?.ledger_sum ?? '—'}</p>
              <p className="mt-1 text-xs text-ink-600">账本汇总</p>
            </div>
            <div className="rounded-md bg-accent-50 p-4">
              <p className="font-num text-xl font-heavy text-accent-600">
                {reconcile?.materialized_balance_sum ?? '—'}
              </p>
              <p className="mt-1 text-xs text-ink-600">物化余额汇总</p>
            </div>
            <div className="rounded-md bg-surface-subtle p-4">
              <p className="font-num text-xl font-heavy text-ink-900">{reconcile?.difference ?? '—'}</p>
              <p className="mt-1 text-xs text-ink-600">差异</p>
            </div>
            <div className="rounded-md bg-surface-subtle p-4">
              <p className="font-num text-sm font-bold text-ink-900">
                {reconcile ? new Date(reconcile.checked_at).toLocaleString() : '—'}
              </p>
              <p className="mt-1 text-xs text-ink-600">对账时间</p>
            </div>
          </div>
        )}
      </section>

      <section className="quest-card p-5">
        <h2 className="text-base font-bold text-ink-900">人工调整积分</h2>
        <p className="mt-1 text-xs text-ink-600">
          写入 admin_adjust 流水并同步记入审计日志；同一操作使用固定 Idempotency-Key。
        </p>
        <form onSubmit={submit} className="mt-4 max-w-lg space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">用户 ID</span>
            <input
              type="number"
              min={1}
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              placeholder="例如 42"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">积分变动（负数扣减）</span>
            <input
              type="number"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="例如 50 或 -50"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">调整原因（至少 5 字）</span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder="补偿任务奖励发放异常"
              className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink-900 outline-none focus:border-brand-500"
            />
          </label>

          {formError && (
            <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          )}
          {result && (
            <div className="rounded-md bg-success/10 px-3 py-2 text-sm text-success">
              调整成功：流水 #{result.ledger_entry_id}，用户 {result.user_id} 当前可用积分{' '}
              {result.available_points}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="quest-btn quest-btn-primary text-sm disabled:opacity-50"
          >
            {submitting ? '提交中…' : '提交调整'}
          </button>
        </form>
      </section>
    </div>
  );
}
