'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import ErrorState from '@/components/ErrorState';
import LoginWall from '@/components/LoginWall';
import SubmissionResult from '@/components/SubmissionResult';
import { ApiError } from '@/lib/api';
import { isAuthenticated, saveReturnTo } from '@/lib/auth';
import type { SubmissionDetail } from '@/lib/types';
import {
  fetchSubmission,
  isTerminalSubmission,
  submissionErrorCopy,
  type ErrorCopy,
} from '@/lib/submission';

const POLL_INTERVAL_MS = 3000;

/** 提交状态查询页：GET /submissions/{id} 轮询，终态或出现审核结论后停止 */
export default function SubmissionStatusPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [authed, setAuthed] = useState<boolean | null>(null);
  const [wallOpen, setWallOpen] = useState(false);
  const [data, setData] = useState<SubmissionDetail | null>(null);
  const [error, setError] = useState<ErrorCopy | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const signedIn = isAuthenticated();
    setAuthed(signedIn);
    if (!signedIn && typeof window !== 'undefined') {
      saveReturnTo(window.location.pathname);
      setWallOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!Number.isFinite(id) || authed !== true) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      try {
        const detail = await fetchSubmission(id);
        if (!active) return;
        setData(detail);
        setError(null);
        const finished =
          isTerminalSubmission(detail.status) || Boolean(detail.verification?.decision);
        if (!finished) timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
      } catch (cause) {
        if (!active) return;
        setError(submissionErrorCopy(cause));
        if (cause instanceof ApiError && cause.code === 20001 && typeof window !== 'undefined') {
          saveReturnTo(window.location.pathname);
          setWallOpen(true);
        }
        // 失败后停止自动轮询，交由用户点 Retry，避免弱网下无限请求
      }
    };

    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [id, authed, retryTick]);

  const retry = () => {
    setError(null);
    setRetryTick((tick) => tick + 1);
  };

  if (authed === null) {
    return (
      <div className="quest-container py-10">
        <div className="quest-card p-8" aria-busy="true">
          <div className="quest-skeleton h-6 w-48" />
          <div className="quest-skeleton mt-6 h-40 w-full" />
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="quest-container py-10">
        <div className="quest-card flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-4 grid h-16 w-16 place-items-center rounded-pill bg-brand-50 text-3xl">
            🔒
          </div>
          <h1 className="text-xl font-heavy text-ink-900">Sign in to see your proof status</h1>
          <p className="mt-2 max-w-md text-sm text-ink-600">
            Proof details are private. Sign in to continue where you left off.
          </p>
          <button
            type="button"
            onClick={() => setWallOpen(true)}
            className="quest-btn quest-btn-primary mt-6 text-sm"
          >
            Log in
          </button>
        </div>
        <LoginWall
          open={wallOpen}
          onClose={() => setWallOpen(false)}
          returnTo={typeof window === 'undefined' ? `/submissions/${id}` : window.location.pathname}
        />
      </div>
    );
  }

  if (!Number.isFinite(id)) {
    return (
      <div className="quest-container py-10">
        <ErrorState
          title="Invalid submission link"
          description="This link looks incomplete. Head back to your quests to find your proof."
        />
      </div>
    );
  }

  if (!data && error) {
    return (
      <div className="quest-container py-10">
        <ErrorState title={error.title} description={error.description} onRetry={retry} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="quest-container py-10" aria-busy="true">
        <div className="quest-card space-y-4 p-6">
          <div className="quest-skeleton h-8 w-2/3" />
          <div className="quest-skeleton h-24 w-full" />
          <p className="text-sm text-ink-400">Loading submission #{id}…</p>
        </div>
      </div>
    );
  }

  const stillPolling = !isTerminalSubmission(data.status) && !data.verification?.decision;

  return (
    <div className="quest-container py-8">
      <nav className="mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-400" aria-label="Breadcrumb">
        <Link href="/tasks" className="hover:text-brand-500">
          Explore
        </Link>
        <span>/</span>
        <span className="text-ink-600">Proof #{data.submission_id}</span>
      </nav>

      <div className="mx-auto grid max-w-3xl gap-5">
        {stillPolling && (
          <p role="status" className="flex items-center gap-2 text-sm text-ink-600">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500/30 border-t-brand-500" />
            Checking verification progress every {POLL_INTERVAL_MS / 1000}s…
          </p>
        )}

        {error && (
          <ErrorState title={error.title} description={error.description} onRetry={retry} />
        )}

        <SubmissionResult submission={data} />

        <div className="quest-card p-5">
          <p className="text-sm text-ink-600">
            Verification follows the L1–L7 risk score; manual reviews take up to 48h.
          </p>
          <Link href="/me/tasks" className="quest-btn quest-btn-ghost mt-4 text-sm">
            Back to my quests →
          </Link>
        </div>
      </div>
    </div>
  );
}
