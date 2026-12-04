'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import LoginWall from '@/components/LoginWall';
import ProgressBar from '@/components/ProgressBar';
import { ApiError, blindboxApi, newIdempotencyKey } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import type {
  BlindboxCatalog,
  BlindboxOpenResult,
  BlindboxOrder,
  BlindboxProgress,
  BlindboxTier,
} from '@/lib/types';

type Phase = 'idle' | 'opening' | 'revealed';

const MONTHLY_LIMIT = 2;
/** 后端 TIER_MULTIPLIER.premium = 2.5；仅当 catalog 未返回 costs 时回退 */
const PREMIUM_FALLBACK_MULTIPLIER = 2.5;

const RARITY_STYLE: Record<string, string> = {
  common: 'bg-surface-subtle text-ink-600',
  rare: 'bg-info/10 text-info',
  epic: 'bg-review/10 text-review',
  legendary: 'bg-warning/10 text-warning',
};

function formatPercent(probability: number): string {
  const value = probability * 100;
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return '请求失败，请稍后重试';
}

/** P-07 虚拟盲盒：真实 API 对接 + 概率明示 + 月限/积分不足分流 + 开箱动画 */
export default function BlindboxPage() {
  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [catalog, setCatalog] = useState<BlindboxCatalog | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [progress, setProgress] = useState<BlindboxProgress | null>(null);
  const [orders, setOrders] = useState<BlindboxOrder[]>([]);
  const [progressError, setProgressError] = useState('');
  const [loadingPrivate, setLoadingPrivate] = useState(false);
  const [tier, setTier] = useState<BlindboxTier>('standard');
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<BlindboxOpenResult | null>(null);
  const [retryKey, setRetryKey] = useState<string | null>(null);
  const [openError, setOpenError] = useState<{ code: number; message: string } | null>(null);
  const [shared, setShared] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError('');
    try {
      setCatalog(await blindboxApi.catalog());
    } catch (error) {
      setCatalogError(messageOf(error));
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadPrivate = useCallback(async () => {
    setLoadingPrivate(true);
    setProgressError('');
    try {
      const [nextProgress, nextOrders] = await Promise.all([
        blindboxApi.progress(),
        blindboxApi.orders(1, 10),
      ]);
      setProgress(nextProgress);
      setOrders(nextOrders.items);
    } catch (error) {
      setProgressError(messageOf(error));
    } finally {
      setLoadingPrivate(false);
    }
  }, []);

  useEffect(() => {
    setAuthed(isAuthenticated());
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (authed) void loadPrivate();
  }, [authed, loadPrivate]);

  const baseCost = catalog?.items[0]?.cost_points ?? 100;
  const costs = catalog?.costs ?? {
    standard: baseCost,
    premium: Math.round(baseCost * PREMIUM_FALLBACK_MULTIPLIER),
  };
  const cost = costs[tier];
  const available = progress?.available_points ?? 0;
  const monthlyOpened = progress?.monthly_opened ?? 0;
  const limitReached = progress !== null && monthlyOpened >= MONTHLY_LIMIT;
  const insufficient = progress !== null && available < cost;
  const busy = phase !== 'idle';

  const openBox = async () => {
    if (!authed) {
      triggerLoginWall({ type: 'openbox' });
      setWallOpen(true);
      return;
    }
    if (busy || limitReached || insufficient) return;

    setOpenError(null);
    // 同一逻辑操作重试复用同一个 key，避免网络重试重复扣分
    const idemKey = retryKey ?? newIdempotencyKey();
    setRetryKey(idemKey);
    setPhase('opening');

    try {
      const opened = await blindboxApi.open(tier, idemKey);
      setResult(opened);
      track('blindbox_opened', { tier, reward_code: opened.reward_code });
      setShared(false);
      setRetryKey(null);
      void loadPrivate();
      window.setTimeout(() => setPhase('revealed'), 850);
    } catch (error) {
      setPhase('idle');
      if (error instanceof ApiError && error.code === 60001) {
        setOpenError({ code: 60001, message: '积分不足，去做任务赚积分' });
      } else if (error instanceof ApiError && error.code === 60002) {
        setOpenError({ code: 60002, message: '本月已达 2 次上限，下月再来' });
      } else {
        setOpenError({ code: error instanceof ApiError ? error.code : -1, message: messageOf(error) });
      }
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard?.writeText('I just opened a ROOIEE blind box! 🎁');
    } catch {
      /* 剪贴板不可用时静默 */
    }
    setShared(true);
  };

  const rewardName = result
    ? catalog?.items.find((item) => item.reward_code === result.reward_code)?.name ?? result.reward_code
    : '';

  return (
    <div data-theme="editorial" className="ed-ground min-h-screen">
    <div className="quest-container py-8">
      {/* [A] 顶部积分 */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-heavy text-ink-900 sm:text-3xl">🎁 Virtual blind box</h1>
          <p className="mt-1 text-sm text-ink-600">
            Turn your points into a surprise. Virtual rewards only — nothing ships.
          </p>
        </div>
        <span className="quest-chip border-0 bg-brand-50 px-4 py-2 text-sm text-brand-600">
          Available: {authed && progress ? progress.available_points : '—'} pts
        </span>
      </div>

      {/* [B] 进度条 */}
      <div className="quest-card mb-6 p-5">
        {authed && progress ? (
          <ProgressBar
            current={progress.available_points}
            target={progress.next_tier_points}
            label={`${Math.max(0, progress.next_tier_points - progress.available_points)} more points → next tier`}
          />
        ) : (
          <p className="text-sm text-ink-600">
            {authed
              ? loadingPrivate
                ? 'Loading your points…'
                : progressError || 'Points unavailable.'
              : 'Log in to see your points and opening progress.'}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* [C] 盲盒主视觉 + 开箱 */}
        <section className="quest-card flex flex-col items-center justify-center p-8 lg:col-span-7">
          <button
            type="button"
            onClick={openBox}
            disabled={busy || (authed && (limitReached || insufficient))}
            className="relative block h-44 w-44 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500 disabled:cursor-default"
            aria-label={`Open ${tier} blind box`}
          >
            <span
              className={`relative block h-full w-full transition-transform duration-500 ease-out ${
                phase === 'idle' ? 'quest-float' : ''
              } ${phase === 'opening' ? 'quest-box-opening scale-110' : ''}`}
            >
              <span className="absolute inset-x-0 top-0 flex h-12 items-center justify-center rounded-t-lg border-b-2 border-brand-700 bg-gradient-to-r from-brand-500 to-brand-600 text-2xl text-white">
                🎀
              </span>
              <span className="absolute inset-x-0 bottom-0 top-11 grid place-items-center overflow-hidden rounded-b-lg bg-gradient-to-br from-brand-500 via-brand-600 to-accent-600 text-6xl font-heavy text-white shadow-card">
                ?
              </span>
            </span>
          </button>

          <div className="mt-6 grid w-full max-w-md grid-cols-2 gap-3">
            {(['standard', 'premium'] as BlindboxTier[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTier(option)}
                disabled={busy}
                className={`rounded-md border px-4 py-3 text-left transition disabled:opacity-50 ${
                  tier === option
                    ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100'
                    : 'border-line bg-surface hover:border-brand-500'
                }`}
                aria-pressed={tier === option}
              >
                <span className="block text-sm font-bold text-ink-900">
                  {option === 'standard' ? 'Standard' : 'Premium'}
                </span>
                <span className="mt-1 block font-num text-xs text-ink-600">{costs[option]} pts</span>
              </button>
            ))}
          </div>

          <p className="mt-6 text-lg font-heavy text-ink-900">What&apos;s inside?</p>

          {!authed ? (
            <div className="mt-3 flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-ink-600">Log in to open a box and track your rewards.</p>
              <button
                type="button"
                onClick={() => {
                  triggerLoginWall({ type: 'openbox' });
                  setWallOpen(true);
                }}
                className="quest-btn quest-btn-primary text-sm"
              >
                Log in to open
              </button>
            </div>
          ) : limitReached ? (
            <div className="mt-3 max-w-sm rounded-md bg-warning/10 px-4 py-3 text-center text-sm text-ink-600">
              本月已达 2 次上限，下月再来。
            </div>
          ) : insufficient ? (
            <div className="mt-3 flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-ink-600">还需要 {cost - available} 积分。</p>
              <Link href="/tasks" className="quest-btn quest-btn-primary text-sm">
                去做任务赚积分
              </Link>
            </div>
          ) : (
            <button
              type="button"
              onClick={openBox}
              disabled={busy}
              className="quest-btn quest-btn-primary mt-4 bg-cta-gradient disabled:opacity-50"
            >
              {phase === 'opening'
                ? 'Opening…'
                : `Open ${tier} box · ${cost} pts`}
            </button>
          )}

          {openError && (
            <div
              role="alert"
              className="mt-4 w-full max-w-sm rounded-md bg-danger/10 px-4 py-3 text-center text-sm text-danger"
            >
              <p>{openError.message}</p>
              {openError.code === 60001 && (
                <Link href="/tasks" className="mt-2 inline-block font-bold underline">
                  前往任务广场 →
                </Link>
              )}
              {openError.code !== 60001 && openError.code !== 60002 && (
                <button type="button" onClick={openBox} className="mt-2 block w-full font-bold underline">
                  重试
                </button>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-ink-400">
            Opened {authed ? monthlyOpened : '—'}/{MONTHLY_LIMIT} this month · max {MONTHLY_LIMIT} per calendar month
          </p>
        </section>

        {/* [D] 概率明示（合规）+ 开箱记录 */}
        <aside className="space-y-6 lg:col-span-5">
          <div className="quest-card p-6">
            <h2 className="text-lg font-bold text-ink-900">Prize pool &amp; odds</h2>
            <p className="mt-1 text-xs text-ink-400">
              Odds are shown before you open — V1.0 rewards are virtual.
            </p>
            {loadingCatalog ? (
              <p className="mt-4 text-sm text-ink-400">Loading prize pool…</p>
            ) : catalogError ? (
              <div className="mt-4 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
                {catalogError}
                <button type="button" onClick={() => void loadCatalog()} className="ml-2 underline">
                  重试
                </button>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {catalog?.items.map((item) => (
                  <li key={item.reward_code} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">{item.name}</p>
                      <span className={`quest-chip mt-1 border-0 ${RARITY_STYLE[item.rarity] ?? ''}`}>
                        {item.rarity.toUpperCase()}
                      </span>
                    </div>
                    <span className="font-num text-sm font-bold text-ink-600">
                      {formatPercent(item.probability)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="quest-card p-6">
            <h2 className="text-lg font-bold text-ink-900">My openings</h2>
            {!authed ? (
              <p className="mt-3 text-sm text-ink-400">Log in to see your opening history.</p>
            ) : orders.length === 0 ? (
              <p className="mt-3 text-sm text-ink-400">No boxes opened yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {orders.map((order) => (
                  <li key={order.order_id ?? order.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-ink-900">
                        {catalog?.items.find((item) => item.reward_code === order.reward_code)?.name ?? order.reward_code}
                      </p>
                      <p className="text-xs text-ink-400">
                        {order.tier} · {order.status ?? 'fulfilled'}
                        {order.created_at ? ` · ${new Date(order.created_at).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <span className="font-num text-sm font-bold text-ink-600">−{order.cost_points}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="quest-card p-6">
            <h2 className="text-lg font-bold text-ink-900">The fine print</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-600">
              <li>· Max {MONTHLY_LIMIT} redemptions per calendar month.</li>
              <li>· Standard {costs.standard} pts / Premium {costs.premium} pts, deducted once per open.</li>
              <li>· V1.0 is virtual only — no mailing address, no real payment.</li>
            </ul>
          </div>
        </aside>
      </div>

      {/* [E] 开箱揭晓层 */}
      {phase === 'revealed' && result && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-ink-900/80 p-4 backdrop-blur-sm">
          <div className="quest-card quest-reveal-in w-full max-w-sm p-8 text-center">
            <div
              className={`mx-auto grid h-20 w-20 place-items-center rounded-pill text-4xl ${
                RARITY_STYLE[result.rarity] ?? ''
              }`}
            >
              ✦
            </div>
            <p className="mt-5 text-xs font-heavy uppercase tracking-widest text-brand-500">
              {result.rarity} reward
            </p>
            <h2 className="mt-2 text-2xl font-heavy text-ink-900">You got it!</h2>
            <p className="mt-3 text-lg font-bold text-brand-600">{rewardName}</p>
            <p className="mt-1 text-xs text-ink-400">
              −{result.cost_points} pts · Virtual reward, no shipping · Order #{result.order_id}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <button type="button" onClick={share} className="quest-btn quest-btn-primary">
                {shared ? 'Copied ✓' : 'Share'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('idle');
                  setResult(null);
                }}
                className="quest-btn quest-btn-ghost"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
    </div>
  );
}
