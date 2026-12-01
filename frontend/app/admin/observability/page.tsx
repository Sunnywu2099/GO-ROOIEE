'use client';

import { useCallback, useEffect, useState } from 'react';
import DataTable, {
  actionButtonClass,
  inputClass,
  Pager,
  StatusChip,
  type Column,
} from '@/components/admin/DataTable';
import { ApiError, adminApi, systemApi } from '@/lib/api';
import type {
  DependencyHealth,
  EventsSummary,
  FeatureFlag,
  NotificationOutbox,
  UtmSession,
} from '@/lib/types';

function messageOf(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

/** W6 后台可观测：依赖健康 / Feature Flags / 埋点北极星 / utm 归因 / 通知 outbox */
export default function ObservabilityPage() {
  const [deps, setDeps] = useState<DependencyHealth[]>([]);
  const [depsError, setDepsError] = useState('');
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [flagsError, setFlagsError] = useState('');
  const [flagBusy, setFlagBusy] = useState<string | null>(null);
  const [summary, setSummary] = useState<EventsSummary | null>(null);
  const [summaryError, setSummaryError] = useState('');

  const [utm, setUtm] = useState<UtmSession[]>([]);
  const [utmCampaign, setUtmCampaign] = useState('');
  const [utmPage, setUtmPage] = useState(1);
  const [utmTotal, setUtmTotal] = useState(0);
  const [utmError, setUtmError] = useState('');

  const [notifications, setNotifications] = useState<NotificationOutbox[]>([]);
  const [notifyPage, setNotifyPage] = useState(1);
  const [notifyTotal, setNotifyTotal] = useState(0);
  const [notifyError, setNotifyError] = useState('');

  const [reload, setReload] = useState(0);
  const refresh = () => setReload((value) => value + 1);

  // 三块卡片各自独立 try/catch：单点失败不影响其它区块
  const loadStatic = useCallback(async () => {
    try {
      const result = await systemApi.dependencies();
      setDeps(result.items);
      setDepsError('');
    } catch (err) {
      setDepsError(messageOf(err, '依赖健康加载失败'));
    }
    try {
      const result = await adminApi.featureFlags();
      setFlags(result.items);
      setFlagsError('');
    } catch (err) {
      setFlagsError(messageOf(err, 'Feature Flags 加载失败'));
    }
    try {
      const result = await adminApi.eventsSummary();
      setSummary(result);
      setSummaryError('');
    } catch (err) {
      setSummaryError(messageOf(err, '埋点汇总加载失败'));
    }
  }, []);

  const loadUtm = useCallback(async () => {
    try {
      const result = await adminApi.utmSessions({
        page: utmPage,
        pageSize: 20,
        utm_campaign: utmCampaign || undefined,
      });
      setUtm(result.items);
      setUtmPage(result.pageMeta.page);
      setUtmTotal(result.pageMeta.totalPages);
      setUtmError('');
    } catch (err) {
      setUtmError(messageOf(err, 'utm 归因加载失败'));
    }
  }, [utmPage, utmCampaign]);

  const loadNotifications = useCallback(async () => {
    try {
      const result = await adminApi.notifications({ page: notifyPage, pageSize: 20 });
      setNotifications(result.items);
      setNotifyPage(result.pageMeta.page);
      setNotifyTotal(result.pageMeta.totalPages);
      setNotifyError('');
    } catch (err) {
      setNotifyError(messageOf(err, '通知 outbox 加载失败'));
    }
  }, [notifyPage]);

  useEffect(() => {
    void loadStatic();
  }, [loadStatic, reload]);

  useEffect(() => {
    void loadUtm();
  }, [loadUtm, reload]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, reload]);

  const toggleFlag = async (flag: FeatureFlag) => {
    if (flagBusy) return;
    setFlagBusy(flag.key);
    setFlagsError('');
    try {
      // PATCH 为写接口，Idempotency-Key 由 lib/api.ts 的 request() 自动注入
      const updated = await adminApi.patchFeatureFlag(flag.key, !flag.enabled);
      setFlags((previous) =>
        previous.map((item) => (item.key === updated.key ? updated : item)),
      );
    } catch (err) {
      setFlagsError(messageOf(err, '开关更新失败'));
    } finally {
      setFlagBusy(null);
    }
  };

  const utmColumns: Column<UtmSession>[] = [
    { key: 'id', label: 'ID', className: 'w-14 font-num' },
    { key: 'session_id', label: 'Session ID', className: 'font-num text-xs' },
    { key: 'utm_source', label: 'Source' },
    { key: 'utm_medium', label: 'Medium' },
    { key: 'utm_campaign', label: 'Campaign' },
    { key: 'landing_path', label: 'Landing Path', className: 'font-num text-xs' },
    {
      key: 'consent_given',
      label: 'Consent',
      render: (row) => (
        <StatusChip value={row.consent_given ? 'granted' : 'denied'} />
      ),
    },
    {
      key: 'user_id',
      label: 'User',
      className: 'font-num',
      render: (row) => row.user_id ?? '—',
    },
    {
      key: 'created_at',
      label: '时间',
      className: 'whitespace-nowrap',
      render: (row) => new Date(row.created_at).toLocaleString(),
    },
  ];

  const notificationColumns: Column<NotificationOutbox>[] = [
    { key: 'id', label: 'ID', className: 'w-14 font-num' },
    { key: 'channel', label: '渠道' },
    { key: 'template', label: '模板' },
    { key: 'recipient', label: '收件人', className: 'max-w-48 truncate' },
    {
      key: 'status',
      label: '状态',
      render: (row) =>
        row.status === 'degraded' ? (
          <span className="quest-chip border-0 bg-danger/10 text-danger">
            {row.status}
          </span>
        ) : (
          <StatusChip value={row.status} />
        ),
    },
    { key: 'provider', label: 'Provider' },
    {
      key: 'created_at',
      label: '时间',
      className: 'whitespace-nowrap',
      render: (row) => new Date(row.created_at).toLocaleString(),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">可观测</h2>
          <p className="mt-1 text-xs text-ink-600">
            W6 · 第三方依赖健康 / 埋点北极星 / utm 归因 / 通知 outbox
          </p>
        </div>
        <button type="button" onClick={refresh} className={actionButtonClass}>
          刷新
        </button>
      </div>

      {/* 第三方依赖健康 */}
      <section className="quest-card p-5">
        <h3 className="text-sm font-bold text-ink-900">第三方依赖健康</h3>
        <p className="mt-1 text-xs text-ink-600">GET /health/dependencies（公开）</p>
        {depsError ? (
          <div className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {depsError}
            <button type="button" onClick={refresh} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {deps.map((dep) => (
              <div
                key={dep.name}
                className="rounded-md border border-line bg-surface-subtle p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink-900">{dep.name}</span>
                  <span
                    className={`quest-chip border-0 ${
                      dep.status === 'degraded'
                        ? 'bg-danger/10 text-danger'
                        : 'bg-success/10 text-success'
                    }`}
                  >
                    {dep.status.toUpperCase()}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-600">
                  {dep.note || '—'}
                </p>
                <p className="mt-1 text-[11px] text-ink-400">
                  configured: {String(dep.configured)} · enabled: {String(dep.enabled)}
                </p>
              </div>
            ))}
            {deps.length === 0 && (
              <p className="text-xs text-ink-400">加载中…</p>
            )}
          </div>
        )}
      </section>

      {/* Feature Flags */}
      <section className="quest-card p-5">
        <h3 className="text-sm font-bold text-ink-900">Feature Flags</h3>
        <p className="mt-1 text-xs text-ink-600">
          PATCH /admin/feature-flags/{'{key}'} · 写操作自动携带 Idempotency-Key
        </p>
        {flagsError && (
          <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {flagsError}
          </p>
        )}
        <div className="mt-4 divide-y divide-line rounded-md border border-line">
          {flags.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-400">
              暂无 Feature Flags
            </p>
          ) : (
            flags.map((flag) => (
              <div
                key={flag.key}
                className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
              >
                <div className="min-w-0">
                  <p className="font-num text-xs font-bold text-ink-900">{flag.key}</p>
                  <p className="mt-0.5 text-xs text-ink-600">{flag.description || '—'}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={flag.enabled}
                  disabled={flagBusy === flag.key}
                  onClick={() => void toggleFlag(flag)}
                  className={`flex items-center gap-2 rounded-pill border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                    flag.enabled
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-line bg-surface-subtle text-ink-600'
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full ${
                      flag.enabled ? 'bg-success' : 'bg-ink-400'
                    }`}
                  />
                  {flag.enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 埋点与北极星 */}
      <section className="quest-card p-5">
        <h3 className="text-sm font-bold text-ink-900">埋点与北极星</h3>
        <p className="mt-1 text-xs text-ink-600">GET /admin/events/summary</p>
        {summaryError ? (
          <div className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {summaryError}
            <button type="button" onClick={refresh} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 rounded-md border-2 border-brand-500 bg-brand-50 p-4">
              <p className="text-[11px] font-bold uppercase tracking-widest text-brand-600">
                NORTH STAR · {summary?.north_star.event_name ?? 'submission_approved'}
              </p>
              <p className="mt-2 font-num text-3xl font-heavy text-brand-600">
                {summary?.north_star.count ?? 0}
              </p>
              <p className="mt-1 text-xs text-ink-600">审核通过提交数（北极星指标）</p>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(summary?.items ?? []).map((item) => (
                <div
                  key={item.event_name}
                  className="flex items-center justify-between gap-2 rounded-md border border-line px-3 py-2"
                >
                  <span className="truncate text-xs text-ink-600">{item.event_name}</span>
                  <span className="font-num text-sm font-bold text-ink-900">
                    {item.count}
                  </span>
                </div>
              ))}
              {(summary?.items ?? []).length === 0 && (
                <p className="text-xs text-ink-400">暂无埋点数据</p>
              )}
            </div>
          </>
        )}
      </section>

      {/* utm 归因 */}
      <section className="quest-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-900">utm 归因</h3>
            <p className="mt-1 text-xs text-ink-600">GET /admin/utm-sessions</p>
          </div>
          <input
            value={utmCampaign}
            onChange={(event) => {
              setUtmCampaign(event.target.value);
              setUtmPage(1);
            }}
            placeholder="utm_campaign"
            aria-label="按 utm_campaign 筛选"
            className={`${inputClass} w-44`}
          />
        </div>
        {utmError ? (
          <div className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {utmError}
            <button type="button" onClick={refresh} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <DataTable
            columns={utmColumns}
            rows={utm}
            rowKey={(row) => row.id}
            emptyText="暂无 utm 会话"
          />
        )}
        <Pager page={utmPage} totalPages={utmTotal} onChange={setUtmPage} />
      </section>

      {/* 通知 outbox */}
      <section className="quest-card p-5">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-ink-900">通知 outbox</h3>
          <p className="mt-1 text-xs text-ink-600">
            GET /admin/notifications · degraded 状态醒目标注
          </p>
        </div>
        {notifyError ? (
          <div className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
            {notifyError}
            <button type="button" onClick={refresh} className="ml-2 underline">
              重试
            </button>
          </div>
        ) : (
          <DataTable
            columns={notificationColumns}
            rows={notifications}
            rowKey={(row) => row.id}
            emptyText="暂无通知记录"
          />
        )}
        <Pager page={notifyPage} totalPages={notifyTotal} onChange={setNotifyPage} />
      </section>
    </div>
  );
}
