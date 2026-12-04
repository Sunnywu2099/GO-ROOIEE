'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import LedgerPanel from '@/components/LedgerPanel';
import LoginWall from '@/components/LoginWall';
import ProgressBar from '@/components/ProgressBar';
import api, { blindboxApi } from '@/lib/api';
import { clearConsoleGate, clearTokens, isAuthenticated, triggerLoginWall } from '@/lib/auth';
import type { BlindboxProgress, User } from '@/lib/types';

const SHORTCUTS = [
  { href: '/tasks', icon: '🧭', label: 'My quests', desc: 'Joined & posted' },
  { href: '/blindbox', icon: '🎁', label: 'Points & boxes', desc: 'Balance and rewards' },
  { href: '/profile', icon: '🔒', label: 'Privacy', desc: 'Cookie & GDPR settings' },
];

/** P-08 个人中心：真实身份 / 盲盒进度 / 积分账本 */
export default function ProfilePage() {
  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [progress, setProgress] = useState<BlindboxProgress | null>(null);
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    setAuthed(isAuthenticated());
  }, []);

  useEffect(() => {
    if (!authed) return;
    void api.me().then(setUser).catch(() => setUser(null));
    void blindboxApi
      .progress()
      .then(setProgress)
      .catch(() => setProgressError('盲盒进度加载失败'));
  }, [authed]);

  if (!authed) {
    return (
      <div className="quest-container py-12">
        <div className="quest-card mx-auto max-w-xl p-8 text-center">
          <span className="text-5xl">👤</span>
          <h1 className="mt-4 text-2xl font-heavy text-ink-900">Your space is waiting</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">
            Sign in to see your points, quests and blind box progress. Browsing stays open to
            everyone.
          </p>
          <button
            type="button"
            onClick={() => {
              triggerLoginWall({ type: 'post' });
              setWallOpen(true);
            }}
            className="quest-btn quest-btn-primary mt-6"
          >
            Log in to continue
          </button>
        </div>
        <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
      </div>
    );
  }

  return (
    <div className="quest-container py-8">
      {/* 身份概览 */}
      <section className="quest-card flex flex-wrap items-center gap-5 p-6">
        <span className="grid h-16 w-16 place-items-center rounded-pill bg-brand-50 text-xl font-heavy text-brand-600">
          {(user?.display_name ?? 'ME').slice(0, 2).toUpperCase()}
        </span>
        <div className="flex-1">
          <h1 className="text-xl font-heavy text-ink-900">{user?.display_name ?? 'Explorer'}</h1>
          <p className="mt-1 text-sm text-ink-600">{user?.email ?? '—'}</p>
          <p className="mt-1 text-xs text-accent-600">
            {user?.email_verified ? '✓ Verified' : 'Verification pending'}
            {user?.created_at ? ` · Member since ${new Date(user.created_at).getFullYear()}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            clearTokens();
            clearConsoleGate();
            setAuthed(false);
            setUser(null);
            setProgress(null);
          }}
          className="quest-btn quest-btn-ghost text-sm"
        >
          Log out
        </button>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* 盲盒进度 + 入口 */}
        <section className="quest-card p-6 lg:col-span-4">
          <h2 className="text-lg font-bold text-ink-900">Blind box progress</h2>
          <div className="mt-6">
            {progress ? (
              <ProgressBar
                current={progress.available_points}
                target={progress.next_tier_points}
                label={`${Math.max(0, progress.next_tier_points - progress.available_points)} more points → next tier`}
              />
            ) : (
              <p className="text-sm text-ink-400">{progressError || 'Loading…'}</p>
            )}
          </div>
          <p className="mt-4 text-xs text-ink-400">
            本月已开 {progress?.monthly_opened ?? '—'}/2 次
          </p>
          <Link href="/blindbox" className="quest-btn quest-btn-primary mt-5 text-sm">
            🎁 开盲盒
          </Link>
        </section>

        {/* 积分余额 + 流水（真实 API） */}
        <div className="lg:col-span-8">
          <LedgerPanel />
        </div>
      </div>

      {/* 快捷入口 */}
      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        {SHORTCUTS.map((item) => (
          <Link key={item.label} href={item.href} className="quest-card quest-card-hover p-5">
            <span className="text-2xl">{item.icon}</span>
            <h3 className="mt-3 font-bold text-ink-900">{item.label}</h3>
            <p className="mt-1 text-xs text-ink-400">{item.desc}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
