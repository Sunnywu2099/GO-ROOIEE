'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import LoginWall from '@/components/LoginWall';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';

interface FormState {
  title: string;
  description: string;
  location_name: string;
  reward_points: string;
  deadline_at: string;
}

type FormErrors = Partial<Record<keyof FormState, string>>;

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  location_name: '',
  reward_points: '',
  deadline_at: '',
};

/** P-04 发布任务：字段级校验 + 提交 loading + 游客登录墙（对齐 02 §4 P-04 / §5.1） */
export default function PublishPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setAuthed(isAuthenticated());
  }, []);

  const update = (key: keyof FormState, value: string) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (form.title.trim().length < 5) next.title = 'Use at least 5 characters.';
    if (form.description.trim().length < 10)
      next.description = 'Tell explorers a bit more (10+ characters).';
    if (!form.location_name.trim()) next.location_name = 'Add a place for your quest.';
    if (!form.reward_points || Number(form.reward_points) < 1)
      next.reward_points = 'Offer at least 1 point.';
    if (!form.deadline_at) next.deadline_at = 'Pick a deadline.';
    else if (new Date(form.deadline_at).getTime() <= Date.now())
      next.deadline_at = 'Deadline must be in the future.';
    return next;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!authed) {
      triggerLoginWall({ type: 'post' });
      setWallOpen(true);
      return;
    }
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    // TODO 接真实 API：api.createTask({ ...form, location:{lat,lng}, reward_points:Number(...) })
    // 真实失败时按 code=10001 把 details.field 映射回 setErrors，保留已填值。
    await new Promise((resolve) => window.setTimeout(resolve, 700));
    setSubmitting(false);
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="quest-container py-12">
        <div className="quest-card mx-auto max-w-xl p-8 text-center">
          <span className="text-5xl">🎉</span>
          <h1 className="mt-4 text-2xl font-heavy text-ink-900">Quest submitted!</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-600">
            Your quest is now <strong className="text-review">pending_review</strong>. We&apos;ll
            publish it once it passes a quick check.
          </p>
          <Link href="/tasks" className="quest-btn quest-btn-primary mt-6">
            Back to quests
          </Link>
        </div>
      </div>
    );
  }

  const fieldClass = (hasError: boolean) =>
    `h-11 w-full rounded-md border bg-surface px-3 text-sm text-ink-900 outline-none transition focus:border-brand-500 ${
      hasError ? 'border-danger' : 'border-line'
    }`;

  return (
    <div className="quest-container max-w-3xl py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-heavy text-ink-900 sm:text-3xl">Post a quest</h1>
        <p className="mt-2 text-sm text-ink-600">
          Turn something you love into a mini adventure for someone else.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="quest-card space-y-5 p-6" noValidate>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-600">
            Title <span className="text-danger">*</span>
          </span>
          <input
            value={form.title}
            onChange={(event) => update('title', event.target.value)}
            placeholder="e.g. Sunset kayak at Marina Green"
            className={fieldClass(Boolean(errors.title))}
          />
          {errors.title && <span className="mt-1 block text-xs text-danger">{errors.title}</span>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-600">
            Description <span className="text-danger">*</span>
          </span>
          <textarea
            value={form.description}
            onChange={(event) => update('description', event.target.value)}
            rows={4}
            placeholder="What should explorers do, and what makes it worth it?"
            className={`${fieldClass(Boolean(errors.description))} h-auto py-3`}
          />
          {errors.description && (
            <span className="mt-1 block text-xs text-danger">{errors.description}</span>
          )}
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">
              Location <span className="text-danger">*</span>
            </span>
            <input
              value={form.location_name}
              onChange={(event) => update('location_name', event.target.value)}
              placeholder="Marina Green, SF"
              className={fieldClass(Boolean(errors.location_name))}
            />
            {errors.location_name && (
              <span className="mt-1 block text-xs text-danger">{errors.location_name}</span>
            )}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink-600">
              Reward points <span className="text-danger">*</span>
            </span>
            <input
              type="number"
              min={1}
              value={form.reward_points}
              onChange={(event) => update('reward_points', event.target.value)}
              placeholder="100"
              className={fieldClass(Boolean(errors.reward_points))}
            />
            {errors.reward_points && (
              <span className="mt-1 block text-xs text-danger">{errors.reward_points}</span>
            )}
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-600">
            Deadline <span className="text-danger">*</span>
          </span>
          <input
            type="datetime-local"
            value={form.deadline_at}
            onChange={(event) => update('deadline_at', event.target.value)}
            className={fieldClass(Boolean(errors.deadline_at))}
          />
          {errors.deadline_at && (
            <span className="mt-1 block text-xs text-danger">{errors.deadline_at}</span>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <button
            type="submit"
            disabled={submitting}
            className="quest-btn quest-btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Publishing…' : 'Post quest'}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setErrors({});
            }}
            className="quest-btn quest-btn-ghost"
          >
            Save draft
          </button>
          <span className="text-xs text-ink-400">
            Drafts stay on this device in V1.0 — no cross-device sync.
          </span>
        </div>
      </form>

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
