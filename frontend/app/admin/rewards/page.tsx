'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import DataTable, { actionButtonClass, inputClass, type Column } from '@/components/admin/DataTable';
import { ApiError, adminApi, blindboxApi, newIdempotencyKey } from '@/lib/api';
import type { BlindboxCatalog, BlindboxCatalogItem, BlindboxRarity, RewardConfigBody } from '@/lib/types';

const RARITIES: BlindboxRarity[] = ['common', 'rare', 'epic', 'legendary'];
const EMPTY_FORM: RewardConfigBody = {
  reward_code: '',
  name: '',
  rarity: 'common',
  probability: 0.5,
  cost_points: 100,
};

export default function AdminRewardsPage() {
  const [catalog, setCatalog] = useState<BlindboxCatalog | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<RewardConfigBody>(EMPTY_FORM);
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setCatalog(await blindboxApi.catalog());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '奖池加载失败');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const edit = (item: BlindboxCatalogItem) => {
    setForm({ ...item });
    setEditing(true);
    setFormError('');
    setNotice('');
  };

  const reset = () => {
    setForm(EMPTY_FORM);
    setEditing(false);
    setFormError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError('');
    setNotice('');
    if (!form.reward_code.trim() || !form.name.trim()) {
      setFormError('请填写奖项代码与名称');
      return;
    }
    if (form.probability < 0 || form.probability > 1) {
      setFormError('概率必须在 0 到 1 之间');
      return;
    }
    if (!Number.isInteger(form.cost_points) || form.cost_points <= 0) {
      setFormError('积分消耗必须为正整数');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await adminApi.saveReward(
        {
          ...form,
          reward_code: form.reward_code.trim(),
          name: form.name.trim(),
        },
        newIdempotencyKey(),
      );
      setNotice(`奖项 ${saved.reward_code} 已保存`);
      reset();
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<BlindboxCatalogItem>[] = [
    { key: 'reward_code', label: '代码', className: 'font-num' },
    { key: 'name', label: '名称' },
    {
      key: 'rarity',
      label: '稀有度',
      render: (row) => <span className="quest-chip border-0">{row.rarity.toUpperCase()}</span>,
    },
    {
      key: 'probability',
      label: '概率',
      className: 'font-num',
      render: (row) => `${(row.probability * 100).toFixed(1)}%`,
    },
    { key: 'cost_points', label: '标准消耗', className: 'font-num' },
    {
      key: 'premium',
      label: '高级消耗',
      className: 'font-num',
      render: (row) => Math.round(row.cost_points * 2.5),
    },
    {
      key: 'actions',
      label: '操作',
      render: (row) => (
        <button type="button" onClick={() => edit(row)} className={actionButtonClass}>
          编辑
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <section className="quest-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-ink-900">盲盒奖池配置</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-md border border-line px-3 py-1.5 text-xs text-ink-600 hover:border-brand-500"
          >
            刷新
          </button>
        </div>
        {error ? (
          <div className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
            <button type="button" onClick={() => void load()} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            rows={catalog?.items ?? []}
            rowKey={(row) => row.reward_code}
            emptyText="暂无奖项"
          />
        )}
      </section>

      <section className="quest-card p-5">
        <h2 className="text-base font-bold text-ink-900">{editing ? '编辑奖项' : '新增奖项'}</h2>
        <p className="mt-1 text-xs text-ink-600">
          保存后概率即时生效并写入审计日志；同一 reward_code 会覆盖原有配置。
        </p>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">奖项代码</span>
            <input
              value={form.reward_code}
              onChange={(event) => setForm({ ...form, reward_code: event.target.value })}
              disabled={editing}
              className={inputClass}
              placeholder="secret_pin"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">名称</span>
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className={inputClass}
              placeholder="Secret pin"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">稀有度</span>
            <select
              value={form.rarity}
              onChange={(event) =>
                setForm({ ...form, rarity: event.target.value as BlindboxRarity })
              }
              className={inputClass}
            >
              {RARITIES.map((rarity) => (
                <option key={rarity} value={rarity}>
                  {rarity}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">概率（0–1）</span>
            <input
              type="number"
              step="0.01"
              min={0}
              max={1}
              value={form.probability}
              onChange={(event) => setForm({ ...form, probability: Number(event.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">标准消耗积分</span>
            <input
              type="number"
              min={1}
              value={form.cost_points}
              onChange={(event) => setForm({ ...form, cost_points: Number(event.target.value) })}
              className={inputClass}
            />
          </label>

          {formError && (
            <p role="alert" className="sm:col-span-2 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          )}
          {notice && (
            <p className="sm:col-span-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success">
              {notice}
            </p>
          )}

          <div className="flex gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="quest-btn quest-btn-primary text-sm disabled:opacity-50"
            >
              {submitting ? '保存中…' : editing ? '保存修改' : '新增奖项'}
            </button>
            <button type="button" onClick={reset} className="quest-btn quest-btn-ghost text-sm">
              取消
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
