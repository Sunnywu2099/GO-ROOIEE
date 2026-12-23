'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import LoginWall from '@/components/LoginWall';
import SubmissionForm from '@/components/SubmissionForm';
import { ApiError, api, taskApi } from '@/lib/api';
import { track } from '@/lib/analytics';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import {
  MOCK_TASKS,
  type MockTask,
  type TaskDetail,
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

/** P-05 执行提交页（对齐 02 §4.4 线框 A~G / §2.1 四态） */
export default function SubmitPage() {
  const params = useParams<{ id: string }>();
  const taskId = Number(params.id);
  const fallback = MOCK_TASKS.find((item) => item.id === taskId) ?? null;
  const [task, setTask] = useState<MockTask | TaskDetail | null>(fallback);
  // Phase 1: 个人参与状态，与 Task 公共发布状态无关。
  const [authed, setAuthed] = useState(false);
  const [participation, setParticipation] = useState<TaskParticipation | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [wallOpen, setWallOpen] = useState(false);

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
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [authed, taskId]);

  useEffect(() => {
    if (!Number.isFinite(taskId)) return;
    let active = true;
    // 真实接口优先；失败时保留 mock 让页面仍可见可交互（W4 联调降级）
    api
      .getTask(taskId)
      .then((detail) => {
        if (active) setTask(detail);
      })
      .catch(() => {
        /* 保持 fallback，页面不白屏 */
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  const handleJoin = () => {
    if (!authed) {
      triggerLoginWall({ type: 'accept', taskId });
      setWallOpen(true);
      return;
    }
    if (joining || participation) return;
    setJoining(true);
    setJoinError(null);
    taskApi
      .acceptTask(taskId)
      .then((result) => setParticipation(result.participation))
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 30002) {
          taskApi
            .getParticipation(taskId)
            .then((state) => setParticipation(state.participation))
            .catch(() => undefined);
          return;
        }
        setJoinError(
          error instanceof ApiError ? error.message : 'Could not accept this experience.',
        );
      })
      .finally(() => setJoining(false));
  };

  if (!Number.isFinite(taskId) || !task) {
    return (
      <div className="quest-container py-10">
        <EmptyState
          emoji="🧭"
          title="This quest isn't here"
          description="It may have been taken down or the link is outdated. Head back to the quest square."
          actionLabel="Back to quests"
          onAction={() => window.location.assign('/tasks')}
        />
      </div>
    );
  }

  return (
    <div className="quest-container py-6 sm:py-8">
      {/* [A][B] 导航 + 任务信息 */}
      <nav className="mb-4 flex flex-wrap items-center gap-2 text-xs text-ink-400" aria-label="Breadcrumb">
        <Link href="/tasks" className="hover:text-brand-500">
          Explore
        </Link>
        <span>/</span>
        <Link href={`/tasks/${taskId}`} className="hover:text-brand-500">
          {task.title}
        </Link>
        <span>/</span>
        <span className="text-ink-600">Submit proof</span>
      </nav>

      <header className="quest-card mb-5 flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-brand-600">
            Submit proof
          </p>
          <h1 className="mt-1 text-2xl font-heavy leading-tight text-ink-900 sm:text-3xl">
            {task.title}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-600">
            <span>📍 {task.location_name}</span>
            <span>·</span>
            <span>⏱ {dueLabel(task.deadline_at)}</span>
          </p>
        </div>
        <span className="quest-chip !bg-brand-50 !text-brand-600">
          {task.reward_points} pts
        </span>
      </header>

      <p className="mb-5 rounded-md bg-surface-subtle px-4 py-3 text-xs leading-relaxed text-ink-600">
        🛡️ Proof checklist: take a live photo on site, confirm GPS within 500m, and write at
        least 10 characters. Verification takes up to 48h.
      </p>

      {/* Phase 1: 个人参与状态；提交前必须已接受该体验 */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-brand-100 bg-brand-50 px-4 py-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-600">
            Your participation
          </p>
          <p className="mt-1 text-sm text-ink-600">
            {participation
              ? PARTICIPATION_LABEL[participation.status] ?? participation.status
              : authed
                ? "You haven't accepted this experience yet — join before submitting proof."
                : 'Sign in to see your own participation state.'}
          </p>
          {joinError && <p className="mt-1 text-xs text-review">{joinError}</p>}
        </div>
        {!participation && (
          <button
            type="button"
            onClick={handleJoin}
            disabled={joining}
            className="quest-btn quest-btn-primary text-sm disabled:opacity-50"
          >
            {joining ? 'Joining…' : 'Accept experience →'}
          </button>
        )}
      </div>

      <SubmissionForm
        taskId={taskId}
        taskLocation={task.location}
        onSubmitted={() => {
          track('submission_submitted', { task_id: taskId });
          // 提交成功后刷新参与状态，反映与 Submission 联动后的最新态。
          if (authed) {
            taskApi
              .getParticipation(taskId)
              .then((state) => setParticipation(state.participation))
              .catch(() => undefined);
          }
        }}
      />
      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
