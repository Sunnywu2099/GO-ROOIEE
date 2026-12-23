'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import LoginWall from '@/components/LoginWall';
import TaskCard from '@/components/TaskCard';
import { ApiError, taskApi } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import { QUEST_CONTENT, getQuestContent, getRelatedContent } from '@/lib/content';
import {
  MOCK_TASKS,
  toDisplayTask,
  type MockTask,
  type TaskParticipation,
} from '@/lib/types';

const PARTICIPATION_LABEL: Record<string, string> = {
  accepted: 'Accepted · ready to go',
  in_progress: 'In progress',
  submitted: 'Proof submitted',
  completed: 'Completed ✓',
  rejected: 'Not approved',
  cancelled: 'Cancelled',
};

function dueLabel(iso: string): string {
  const days = Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
  );
  return days === 0 ? 'Due today' : `Due in ${days}d`;
}

/** P-03 任务详情（对齐 02 §4.3 线框 A~E，文案由 lib/content.ts 统一供给） */
export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const taskId = Number(params.id);
  const contentIndex = MOCK_TASKS.findIndex((item) => item.id === taskId);
  const fallbackIndex =
    contentIndex >= 0 ? contentIndex : Math.abs(taskId || 1) % QUEST_CONTENT.length;
  const content = getQuestContent(taskId, fallbackIndex);
  const related = getRelatedContent(fallbackIndex)
    .map((item) => MOCK_TASKS.find((candidate) => candidate.id === item.mockId))
    .filter((item): item is MockTask => Boolean(item));

  // 首屏直接输出内容层（静态 HTML 有完整内容），真实 GET /tasks/{id} 到达后静默替换。
  const [task, setTask] = useState<MockTask | null>(() => {
    const exact = MOCK_TASKS.find((item) => item.id === taskId);
    if (exact) return exact;
    return { ...MOCK_TASKS[fallbackIndex], id: taskId };
  });
  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  // Phase 1: 个人参与状态来自 /tasks/{id}/participation，不从 Task.status 推断。
  const [participation, setParticipation] = useState<TaskParticipation | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setAuthed(isAuthenticated());
  }, []);

  useEffect(() => {
    if (!authed || !Number.isFinite(taskId)) return;
    let active = true;
    taskApi
      .getParticipation(taskId)
      .then((state) => {
        if (active) setParticipation(state.participation);
      })
      .catch(() => {
        /* 接口不可用时保持未参与视图，后端唯一约束仍是最终防线 */
      });
    return () => {
      active = false;
    };
  }, [authed, taskId]);

  useEffect(() => {
    if (!Number.isFinite(taskId)) return;
    let active = true;
    taskApi
      .getTask(taskId)
      .then((detail) => {
        if (active) {
          setTask(toDisplayTask(detail, fallbackIndex));
          setLoadError(false);
        }
      })
      .catch(() => {
        // 真实任务 id 在接口不可用/不存在时回退到友好空态；mock id 保留首屏内容。
        if (active && !MOCK_TASKS.some((item) => item.id === taskId)) setTask(null);
      });
    track('task_viewed', { task_id: taskId });
    return () => {
      active = false;
    };
  }, [taskId, fallbackIndex, reloadKey]);

  if (loadError) {
    return (
      <div className="quest-container py-10">
        <ErrorState
          title="Couldn&apos;t load this quest"
          description="Connection lost. Tap retry or head back to the quest square."
          onRetry={() => {
            setLoadError(false);
            setReloadKey((value) => value + 1);
          }}
        />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="quest-container py-10">
        <EmptyState
          emoji="🧭"
          title="This quest isn&apos;t here"
          description="It may have been taken down or the link is outdated. There are plenty more waiting."
          actionLabel="Back to quests"
          onAction={() => router.push('/tasks')}
        />
      </div>
    );
  }

  // 仅表示「这个公共体验是否开放加入」，与个人是否参与无关。
  const blocked = task.status !== 'open';
  const hasJoined = participation !== null;
  const canSubmit =
    participation?.status === 'accepted' || participation?.status === 'in_progress';

  const handleAccept = () => {
    if (!authed) {
      triggerLoginWall({ type: 'accept', taskId: task.id });
      setWallOpen(true);
      return;
    }
    if (accepting || hasJoined || blocked) return;
    setAccepting(true);
    setAcceptError(null);
    taskApi
      .acceptTask(task.id)
      .then((result) => setParticipation(result.participation))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 30002) {
          // 后端已有参与关系（并发/重复点击）：读回真实状态而不是误判。
          taskApi
            .getParticipation(task.id)
            .then((state) => setParticipation(state.participation))
            .catch(() => undefined);
          return;
        }
        setAcceptError(
          error instanceof ApiError ? error.message : 'Could not accept this quest. Try again.',
        );
      })
      .finally(() => setAccepting(false));
  };

  const acceptLabel = hasJoined
    ? PARTICIPATION_LABEL[participation!.status] ?? 'Joined ✓'
    : accepting
      ? 'Joining…'
      : blocked
        ? 'Not available'
        : 'Accept quest →';

  return (
    <div className="quest-container py-6">
      {/* [A][B] 返回 + 面包屑 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-2 text-xs text-ink-400" aria-label="Breadcrumb">
          <Link href="/tasks" className="hover:text-brand-500">
            Explore
          </Link>
          <span>/</span>
          <span>{content.category}</span>
          <span>/</span>
          <span className="text-ink-600">{task.title}</span>
        </nav>
        <Link href="/tasks" className="text-sm font-medium text-ink-600 hover:text-brand-500">
          ‹ Back to quests
        </Link>
      </div>

      {/* [E] 状态提示条 */}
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
            <span className="absolute bottom-4 left-4 rounded-pill bg-rx-ink/85 px-3 py-1.5 text-[10px] font-bold tracking-widest text-white">
              {content.category}
            </span>
          </div>

          <div>
            <h1 className="text-2xl font-heavy leading-tight text-ink-900 sm:text-3xl">
              {task.emoji} {task.title}
            </h1>
            <p className="mt-2 font-display text-lg font-semibold text-ink-600">
              {content.tagline}
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold text-ink-600">
              <span className="rounded-pill bg-brand-50 px-3 py-1.5">⏱ {content.duration}</span>
              <span className="rounded-pill bg-accent-50 px-3 py-1.5">✦ {content.difficulty}</span>
              <span className="rounded-pill bg-review/10 px-3 py-1.5">📍 {task.distance_km} km</span>
              <span className="rounded-pill bg-warning/10 px-3 py-1.5">
                🕒 {dueLabel(task.deadline_at)}
              </span>
            </div>
          </div>

          <section className="quest-card p-5">
            <h2 className="text-lg font-bold text-ink-900">About this quest</h2>
            {content.brief.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-relaxed text-ink-600">
                {paragraph}
              </p>
            ))}
            <p className="mt-4 rounded-md bg-surface-subtle px-4 py-3 text-sm leading-relaxed text-ink-600">
              {task.description}
            </p>
          </section>

          <section className="quest-card p-5">
            <h2 className="text-lg font-bold text-ink-900">How to complete it</h2>
            <ol className="mt-4 space-y-4">
              {content.steps.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center text-sm font-bold ${
                      index === 0
                        ? 'bg-[var(--ed-acid)] text-[var(--ed-acid-ink)]'
                        : 'border border-[var(--ed-ink)] text-[var(--ed-ink)]'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink-900">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink-600">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid gap-5 sm:grid-cols-2">
            <section className="quest-card p-5">
              <h2 className="text-lg font-bold text-ink-900">What to bring</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-600">
                {content.gear.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span aria-hidden>✦</span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
            <section className="quest-card p-5">
              <h2 className="text-lg font-bold text-ink-900">Field tips</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-600">
                {content.tips.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span aria-hidden>↗</span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="quest-card p-5">
            <h2 className="text-lg font-bold text-ink-900">A caption like this works</h2>
            <blockquote className="mt-3 border-l-4 border-rx-blue pl-4 text-sm italic leading-relaxed text-ink-600">
              “{content.exampleCaption}”
            </blockquote>
            <p className="mt-3 text-xs text-ink-400">
              Ten characters is the minimum. Honest and specific beats polished every time.
            </p>
          </section>

          <section className="quest-card overflow-hidden p-5">
            <h2 className="text-lg font-bold text-ink-900">Where to go</h2>
            <p className="mt-2 text-sm text-ink-600">
              📍 {task.location_name} · {task.location.lat.toFixed(4)},{' '}
              {task.location.lng.toFixed(4)}
            </p>
            <div className="mt-4 grid h-40 place-items-center rounded-md bg-[repeating-linear-gradient(45deg,var(--surface-subtle),var(--surface-subtle)_10px,var(--border)_10px,var(--border)_11px)] text-center text-sm text-ink-400">
              <span>
                🗺️ Static location preview
                <span className="mt-1 block text-xs">
                  No map service is connected — the place name and coordinates are all you need.
                </span>
              </span>
            </div>
          </section>

          <section className="rounded-md border border-warning/20 bg-warning/5 p-5">
            <h2 className="text-base font-bold text-ink-900">🛡️ Verification &amp; safety</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              A live photo (EXIF timestamp after acceptance), GPS within 500m and a short note are
              required. Verification is automatic for most submissions and takes up to 48h for a
              human review. Never trespass, never enter private property, and check local
              conditions before you set off.
            </p>
            <p className="mt-3 text-sm font-medium text-ink-900">{content.rewardNote}</p>
            <Link href="/faq" className="mt-3 inline-block text-sm font-bold text-brand-600 hover:underline">
              Read the full FAQ →
            </Link>
          </section>
        </article>

        {/* [D] 右接受卡 */}
        <aside className="lg:col-span-5">
          <div className="quest-card sticky top-24 hidden p-6 lg:block">
            <p className="text-sm text-ink-600">You&apos;ll earn</p>
            <p className="mt-1 font-num text-3xl font-heavy text-brand-500">
              {task.reward_points} <span className="text-base text-ink-600">points</span>
            </p>
            <div className="my-5 border-t border-line pt-5 text-sm text-ink-600">
              <p>📍 {task.distance_km} km away · {dueLabel(task.deadline_at)}</p>
              <p className="mt-2">⏱ {content.duration} · {content.difficulty}</p>
              <p className="mt-2">🌍 Public experience · everyone joins independently</p>
              <p className={`mt-2 ${hasJoined ? 'font-bold text-accent-600' : 'text-ink-400'}`}>
                {hasJoined
                  ? `Your status: ${PARTICIPATION_LABEL[participation!.status] ?? participation!.status}`
                  : "You haven't joined this experience yet"}
              </p>
            </div>
            {acceptError && (
              <p className="mb-3 rounded-md bg-review/10 px-3 py-2 text-xs text-ink-600">
                {acceptError}
              </p>
            )}
            <button
              type="button"
              onClick={handleAccept}
              disabled={blocked || hasJoined || accepting}
              className="quest-btn quest-btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {acceptLabel}
            </button>
            {canSubmit && (
              <Link
                href={`/tasks/${task.id}/submit`}
                className="quest-btn quest-btn-ghost mt-3 block w-full text-center"
              >
                Submit your proof →
              </Link>
            )}
            <p className="mt-3 text-center text-xs text-ink-400">
              {hasJoined
                ? 'Your progress is yours alone — others can still join.'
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
              disabled={blocked || hasJoined || accepting}
              className="quest-btn quest-btn-primary flex-1 text-sm disabled:opacity-50"
            >
              {acceptLabel}
            </button>
          </div>
        </aside>
      </div>

      {/* 相关推荐 */}
      <section className="mt-14 border-t border-line pt-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="ed-eyebrow">KEEP EXPLORING</p>
            <h2 className="rx-display mt-2 text-3xl leading-tight text-rx-ink">
              More quests like this.
            </h2>
          </div>
          <Link href="/tasks" className="text-sm font-bold text-brand-600 hover:underline">
            See all quests →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((item) => (
            <TaskCard key={item.id} task={item} index={MOCK_TASKS.indexOf(item)} />
          ))}
        </div>
      </section>

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
