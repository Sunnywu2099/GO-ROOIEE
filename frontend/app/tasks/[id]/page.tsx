'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import LoginWall from '@/components/LoginWall';
import { taskApi } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import { MOCK_TASKS, toDisplayTask, type MockTask } from '@/lib/types';

function dueLabel(iso: string): string {
  const days = Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
  );
  return days === 0 ? 'Due today' : `Due in ${days}d`;
}

/** P-03 任务详情（对齐 02 §4.3 线框 A~E） */
export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const taskId = Number(params.id);
  // W6：真实 GET /tasks/{id} 优先，MOCK_TASKS 作为首屏/失败降级值
  const [task, setTask] = useState<MockTask | null>(
    () => MOCK_TASKS.find((item) => item.id === taskId) ?? null,
  );

  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    setAuthed(isAuthenticated());
  }, []);

  useEffect(() => {
    if (!Number.isFinite(taskId)) return;
    let active = true;
    const skinIndex = MOCK_TASKS.findIndex((item) => item.id === taskId);
    taskApi
      .getTask(taskId)
      .then((detail) => {
        if (active) setTask(toDisplayTask(detail, skinIndex >= 0 ? skinIndex : 0));
      })
      .catch(() => {
        /* 保留 fallback，页面不白屏 */
      });
    track('task_viewed', { task_id: taskId });
    return () => {
      active = false;
    };
  }, [taskId]);
  if (loadError) {
    return (
      <div className="quest-container py-10">
        <ErrorState
          title="Couldn't load this quest"
          description="Connection lost. Tap retry or head back to the quest square."
          onRetry={() => setLoadError(false)}
        />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="quest-container py-10">
        <EmptyState
          emoji="🧭"
          title="This quest isn't here"
          description="It may have been taken down or the link is outdated. There are plenty more waiting."
          actionLabel="Back to quests"
          onAction={() => router.push('/tasks')}
        />
      </div>
    );
  }

  const blocked = task.status !== 'open'; // pending_review / closed 时游客见状态说明
  const remaining = task.max_acceptants - task.accept_count;

  const handleAccept = () => {
    if (!authed) {
      triggerLoginWall({ type: 'accept', taskId: task.id });
      setWallOpen(true);
      return;
    }
    setAccepted(true);
  };

  return (
    <div className="quest-container py-6">
      {/* [A][B] 返回 + 面包屑 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-2 text-xs text-ink-400" aria-label="Breadcrumb">
          <Link href="/tasks" className="hover:text-brand-500">
            Explore
          </Link>
          <span>/</span>
          <span>Food &amp; City</span>
          <span>/</span>
          <span className="text-ink-600">{task.title}</span>
        </nav>
        <Link href="/tasks" className="text-sm font-medium text-ink-600 hover:text-brand-500">
          ‹ Back to quests
        </Link>
      </div>

      {/* [E] 状态提示条：非 open 时禁用接受并给替代 CTA */}
      {blocked && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-review/20 bg-review/5 px-4 py-3 text-sm text-ink-600">
          <span>
            🔒 This quest is {task.status.replace('_', ' ')} right now and isn&apos;t accepting
            explorers.
          </span>
          <Link href="/tasks" className="font-bold text-brand-600 hover:underline">
            See other quests →
          </Link>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        {/* [C] 左主区 */}
        <article className="space-y-6 lg:col-span-7">
          <div
            className={`relative aspect-video overflow-hidden rounded-lg bg-gradient-to-br ${task.coverTone}`}
          >
            <span className="absolute inset-0 grid place-items-center text-8xl">{task.emoji}</span>
            <span className="quest-chip absolute left-4 top-4 border-0 bg-white/90 text-brand-600">
              {task.reward_points} pts
            </span>
          </div>

          <div>
            <h1 className="text-2xl font-heavy leading-tight text-ink-900 sm:text-3xl">
              {task.emoji} {task.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-600">
              <span>📍 {task.location_name}</span>
              <span>·</span>
              <span>⏱ {dueLabel(task.deadline_at)}</span>
            </p>
          </div>

          <section className="quest-card p-5">
            <h2 className="text-lg font-bold text-ink-900">About this quest</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-600">{task.description}</p>
          </section>

          <section className="quest-card p-5">
            <h2 className="text-lg font-bold text-ink-900">How to complete it</h2>
            <ol className="mt-3 space-y-2 text-sm text-ink-600">
              <li>1. Accept the quest and head to the location.</li>
              <li>2. Take a live photo on site — uploads from your gallery are rejected.</li>
              <li>3. Stay within 500m and write at least 10 characters about it.</li>
            </ol>
          </section>

          <section className="quest-card overflow-hidden p-5">
            <h2 className="text-lg font-bold text-ink-900">Where to go</h2>
            <p className="mt-2 text-sm text-ink-600">
              📍 {task.location_name} · {task.location.lat.toFixed(4)},{' '}
              {task.location.lng.toFixed(4)}
            </p>
            {/* 静态地图占位：V1.0 不接地图交互（02 §4.2 注） */}
            <div className="mt-4 grid h-40 place-items-center rounded-md bg-[repeating-linear-gradient(45deg,var(--surface-subtle),var(--surface-subtle)_10px,var(--border)_10px,var(--border)_11px)] text-sm text-ink-400">
              🗺️ Static map preview
            </div>
          </section>

          <p className="rounded-md bg-warning/10 px-4 py-3 text-sm text-ink-600">
            🛡️ Anti-cheat: a live photo (EXIF time after acceptance) and GPS within 500m are
            required. Verification takes up to 48h.
          </p>
        </article>

        {/* [D] 右接受卡：lg sticky；sm 底部固定操作条 */}
        <aside className="lg:col-span-5">
          <div className="quest-card sticky top-24 hidden p-6 lg:block">
            <p className="text-sm text-ink-600">You&apos;ll earn</p>
            <p className="mt-1 font-num text-3xl font-heavy text-brand-500">
              {task.reward_points} <span className="text-base text-ink-600">points</span>
            </p>
            <div className="my-5 border-t border-line pt-5 text-sm text-ink-600">
              <p>📍 {task.distance_km} km away · {dueLabel(task.deadline_at)}</p>
              <p className="mt-2">👥 1 person · {task.accept_count} accepted</p>
              <p className="mt-2 text-accent-600">{remaining} slot left</p>
            </div>
            <button
              type="button"
              onClick={handleAccept}
              disabled={blocked || accepted}
              className="quest-btn quest-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {accepted ? 'Accepted ✓' : blocked ? 'Not available' : 'Accept quest →'}
            </button>
            <p className="mt-3 text-center text-xs text-ink-400">
              {accepted
                ? 'Verifying — we will email you within 48h.'
                : blocked
                  ? 'Check back later or explore other quests.'
                  : 'Free to join · No payment required'}
            </p>
          </div>

          <div className="fixed bottom-16 left-0 right-0 z-30 flex items-center gap-3 border-t border-line bg-surface px-4 py-3 shadow-card lg:hidden">
            <div className="flex-1">
              <p className="font-num text-lg font-heavy text-brand-500">
                {task.reward_points} pts
              </p>
              <p className="text-xs text-ink-400">{dueLabel(task.deadline_at)}</p>
            </div>
            <button
              type="button"
              onClick={handleAccept}
              disabled={blocked || accepted}
              className="quest-btn quest-btn-primary flex-1 text-sm disabled:opacity-50"
            >
              {accepted ? 'Accepted ✓' : blocked ? 'Not available' : 'Accept quest →'}
            </button>
          </div>
        </aside>
      </div>

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
