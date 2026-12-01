'use client';

import Link from 'next/link';
import type { SubmissionStatus, VerificationResult } from '@/lib/types';

interface SubmissionResultProps {
  submission: {
    submission_id: number;
    status: SubmissionStatus;
    attempt: number;
    verification?: VerificationResult | null;
  };
  /** 从提交页进入时可带任务 ID，直接给「Resubmit (1/1)」入口 */
  taskId?: number;
}

interface FlagRow {
  key: string;
  score?: number;
  detail?: string;
}

function formatDetail(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string') return value.slice(0, 160);
  try {
    const raw = JSON.stringify(value);
    return raw.length > 160 ? `${raw.slice(0, 160)}…` : raw;
  } catch {
    return String(value).slice(0, 160);
  }
}

/** flags 兼容 §1.1 数组 schema 与 §3.2 JSONB 对象快照 */
function normalizeFlags(flags: VerificationResult['flags'] | undefined): FlagRow[] {
  if (!flags) return [];
  if (Array.isArray(flags)) {
    return flags.map((flag, index) => ({
      key: flag.layer || `Flag ${index + 1}`,
      score: flag.score,
      detail: formatDetail(flag.detail),
    }));
  }
  return Object.entries(flags).map(([key, value]) =>
    typeof value === 'number'
      ? { key, score: value }
      : { key, detail: formatDetail(value) },
  );
}

const STATUS_LABEL: Record<SubmissionStatus, string> = {
  uploading: 'Uploading',
  submitted: 'Submitted',
  verifying: 'Verifying',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  resubmit_allowed: 'Resubmit allowed',
};

/**
 * P-05 [G] 提交结果三分支（对齐 02 §5.2 审核态/驳回文案、01 §2.4 分档）：
 * auto_approve → 成功；manual → 人工审核中；reject → 失败 + 重提引导。
 */
export default function SubmissionResult({
  submission,
  taskId,
}: SubmissionResultProps) {
  const verification = submission.verification ?? null;
  const decision = verification?.decision;
  const branch =
    decision === 'auto_approve' || submission.status === 'approved'
      ? 'approved'
      : decision === 'reject' || submission.status === 'rejected'
        ? 'rejected'
        : decision === 'manual' || submission.status === 'under_review'
          ? 'manual'
          : 'pending';

  const theme = {
    approved: { card: 'border-success/25 bg-success/5', text: 'text-success', icon: '✅' },
    manual: { card: 'border-review/25 bg-review/5', text: 'text-review', icon: '🔍' },
    rejected: { card: 'border-danger/25 bg-danger/5', text: 'text-danger', icon: '⚠️' },
    pending: { card: 'border-info/25 bg-info/5', text: 'text-info', icon: '⏳' },
  }[branch];

  const headline = {
    approved: 'Proof approved — nice work!',
    manual: 'Your proof is under review',
    rejected: "Your proof didn't pass",
    pending: 'Verifying your proof',
  }[branch];

  const description = {
    approved: 'Your points are on their way. Keep exploring!',
    manual: "Verifying — we'll email you within 48h.",
    rejected:
      'The review found an issue with this proof. You can resubmit once if you still have a chance left.',
    pending: 'This usually takes a few moments. You can safely leave this page.',
  }[branch];

  const flags = normalizeFlags(verification?.flags);

  return (
    <section className="quest-card overflow-hidden" aria-labelledby="submission-result-title">
      <div className={`border-b px-5 py-5 sm:px-6 ${theme.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="submission-result-title"
            className={`text-xl font-heavy sm:text-2xl ${theme.text}`}
          >
            {theme.icon} {headline}
          </h2>
          <span className="quest-chip !bg-surface/80 !text-ink-600">
            {STATUS_LABEL[submission.status]}
          </span>
        </div>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-600">{description}</p>
      </div>

      <div className="space-y-5 px-5 py-5 sm:px-6">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-400">Submission ID</dt>
            <dd className="mt-1 font-num text-sm font-bold text-ink-900">
              #{submission.submission_id}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">Decision</dt>
            <dd className="mt-1 font-num text-sm font-bold text-ink-900">
              {decision ? decision.replace('_', ' ') : 'pending'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-400">Attempt</dt>
            <dd className="mt-1 font-num text-sm font-bold text-ink-900">
              {submission.attempt} / 2
            </dd>
          </div>
        </dl>

        {verification && (
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-ink-600">
              <span>Risk score</span>
              <span className="font-num font-bold text-ink-900">
                {verification.total_score}/100
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-pill bg-surface-subtle">
              <div
                className="h-full rounded-pill bg-progress-fill"
                style={{ width: `${Math.min(100, Math.max(0, verification.total_score))}%` }}
                role="progressbar"
                aria-valuenow={verification.total_score}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Risk score"
              />
            </div>
            <p className="mt-2 text-[11px] text-ink-400">
              &lt;30 auto approve · 30–70 manual review · &gt;70 reject
            </p>
          </div>
        )}

        {flags.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-bold text-ink-900">Verification signals</h3>
            <ul className="space-y-2">
              {flags.map((flag, index) => (
                <li
                  key={`${flag.key}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-subtle px-3 py-2 text-xs"
                >
                  <span className="font-medium text-ink-900">{flag.key}</span>
                  <span className="flex items-center gap-2 text-ink-600">
                    {typeof flag.score === 'number' && (
                      <span className="font-num font-bold">{flag.score}</span>
                    )}
                    {flag.detail && (
                      <span className="max-w-[280px] truncate" title={flag.detail}>
                        {flag.detail}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          {branch === 'rejected' && (
            <Link
              href={taskId ? `/tasks/${taskId}/submit` : '/me/tasks'}
              className="quest-btn quest-btn-primary text-sm"
            >
              Resubmit (1/1)
            </Link>
          )}
          <Link href="/me/tasks" className="quest-btn quest-btn-ghost text-sm">
            Back to my quests →
          </Link>
        </div>
      </div>
    </section>
  );
}
