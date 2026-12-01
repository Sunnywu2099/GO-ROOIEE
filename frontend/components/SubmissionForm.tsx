'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import ErrorState from '@/components/ErrorState';
import GpsCapture from '@/components/GpsCapture';
import LoginWall from '@/components/LoginWall';
import PhotoCapture from '@/components/PhotoCapture';
import SubmissionResult from '@/components/SubmissionResult';
import { ApiError, newIdempotencyKey } from '@/lib/api';
import { isAuthenticated, saveReturnTo } from '@/lib/auth';
import type { GeoPoint, SubmissionCreateResult } from '@/lib/types';
import {
  buildDeviceSignals,
  createSubmission,
  isoNow,
  MAX_TEXT_LENGTH,
  MIN_TEXT_LENGTH,
  requestUploadUrl,
  submissionErrorCopy,
  uploadToPresignedUrl,
  type ErrorCopy,
  type GpsProof,
  type PhotoProof,
} from '@/lib/submission';

interface SubmissionFormProps {
  taskId: number;
  /** 任务坐标，用于前端距离提示（不硬拒） */
  taskLocation?: GeoPoint;
  /** W6：提交成功回调（仅用于埋点，不参与提交链路） */
  onSubmitted?: () => void;
}

type Phase = 'idle' | 'uploading' | 'submitting';
type FieldErrors = { photo?: string; gps?: string; text?: string };

/** P-05 提交表单核心：四态（loading / empty / error / 无权限）+ 真实三步提交链路 */
export default function SubmissionForm({
  taskId,
  taskLocation,
  onSubmitted,
}: SubmissionFormProps) {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [wallOpen, setWallOpen] = useState(false);
  const [photo, setPhoto] = useState<PhotoProof | null>(null);
  const [gps, setGps] = useState<GpsProof | null>(null);
  const [text, setText] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [phase, setPhase] = useState<Phase>('idle');
  const [submitError, setSubmitError] = useState<ErrorCopy | null>(null);
  const [result, setResult] = useState<SubmissionCreateResult | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);

  const draftKey = `questly.draft.submit.${taskId}`;
  const charCount = Array.from(text).length;
  const busy = phase !== 'idle';
  const ready = Boolean(photo && gps && charCount >= MIN_TEXT_LENGTH);

  useEffect(() => {
    const signedIn = isAuthenticated();
    setAuthed(signedIn);
    if (!signedIn && typeof window !== 'undefined') {
      saveReturnTo(window.location.pathname, { type: 'submit', taskId });
      setWallOpen(true);
    }
    // 02 §5.3：草稿仅存本地浏览器，登录后续填
    try {
      const saved = window.localStorage.getItem(draftKey);
      if (saved) setText(saved.slice(0, MAX_TEXT_LENGTH));
    } catch {
      /* 隐私模式下 localStorage 不可用，忽略 */
    }
  }, [draftKey, taskId]);

  const saveDraft = () => {
    try {
      window.localStorage.setItem(draftKey, text);
      setDraftSaved(true);
      window.setTimeout(() => setDraftSaved(false), 2000);
    } catch {
      /* 忽略存储不可用 */
    }
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    if (!photo) next.photo = 'Take a live photo before submitting.';
    if (!gps) next.gps = 'Confirm your location before submitting.';
    if (charCount < MIN_TEXT_LENGTH) {
      next.text = `Add at least ${MIN_TEXT_LENGTH} characters about your experience.`;
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (busy) return; // 防连点
    setSubmitError(null);
    if (!validate()) return;
    if (!photo || !gps) return; // TS 收窄：后续直传与提交均需要证据

    setPhase('uploading');
    try {
      // ① S3 预签名 URL（写接口，独立幂等键）
      const upload = await requestUploadUrl(
        {
          task_id: taskId,
          content_type: photo.contentType,
          sha256: photo.sha256,
          size_bytes: photo.sizeBytes,
        },
        newIdempotencyKey(),
      );

      // ② 客户端直传原图（站外 URL）
      await uploadToPresignedUrl({
        uploadUrl: upload.upload_url,
        method: upload.method,
        contentType: photo.contentType,
        file: photo.file,
      });

      // ③ 提交元数据触发 L1-L7（写接口，独立幂等键）
      setPhase('submitting');
      const created = await createSubmission(
        {
          task_id: taskId,
          object_key: upload.object_key,
          gps: { lat: gps.lat, lng: gps.lng },
          ...(typeof gps.accuracy === 'number' ? { gps_accuracy_m: gps.accuracy } : {}),
          text_content: text,
          client_submitted_at: isoNow(),
          device_signals: buildDeviceSignals(gps.accuracy),
        },
        newIdempotencyKey(),
      );
      setResult(created);
      onSubmitted?.();
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        /* 忽略 */
      }
    } catch (error) {
      const copy = submissionErrorCopy(error);
      const code = error instanceof ApiError ? error.code : -1;
      if (code === 40002) {
        setFieldErrors((prev) => ({ ...prev, text: copy.description }));
      } else if (code === 40003) {
        setFieldErrors((prev) => ({ ...prev, gps: copy.description }));
      } else if (code === 40006) {
        setFieldErrors((prev) => ({ ...prev, photo: copy.description }));
      } else {
        setSubmitError(copy); // 网络/上传失败保留全部草稿，可原地重试
      }
    } finally {
      setPhase('idle');
    }
  };

  /* ------------------------------ 无权限态 ------------------------------ */
  if (authed === null) {
    return (
      <div className="quest-card p-8" aria-busy="true">
        <div className="quest-skeleton h-6 w-40" />
        <div className="quest-skeleton mt-6 h-40 w-full" />
        <p className="mt-4 text-sm text-ink-400">Checking your session…</p>
      </div>
    );
  }

  if (!authed) {
    return (
      <>
        <div className="quest-card flex flex-col items-center px-6 py-14 text-center">
          <div className="mb-4 grid h-16 w-16 place-items-center rounded-pill bg-brand-50 text-3xl">
            🔒
          </div>
          <h2 className="text-xl font-heavy text-ink-900">Sign in to submit your proof</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-600">
            You can explore all quests as a guest. Sign in to upload proof and earn points.
          </p>
          <button
            type="button"
            onClick={() => setWallOpen(true)}
            className="quest-btn quest-btn-primary mt-6 text-sm"
          >
            Log in to continue
          </button>
        </div>
        <LoginWall
          open={wallOpen}
          onClose={() => setWallOpen(false)}
          returnTo={typeof window === 'undefined' ? `/tasks/${taskId}/submit` : window.location.pathname}
        />
      </>
    );
  }

  /* ------------------------------ 提交成功 ------------------------------ */
  if (result) {
    return (
      <div className="grid gap-5">
        <SubmissionResult
          submission={{
            submission_id: result.submission_id,
            status: result.status,
            attempt: result.attempt,
          }}
          taskId={taskId}
        />
        <div className="quest-card flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-ink-600">
            Want live verification progress? Check the submission status page.
          </p>
          <Link
            href={`/submissions/${result.submission_id}`}
            className="quest-btn quest-btn-primary text-sm"
          >
            View live status →
          </Link>
        </div>
      </div>
    );
  }

  /* ------------------------------ 表单主体 ------------------------------ */
  const steps = [
    { label: 'Snap photo', done: Boolean(photo) },
    { label: 'Location', done: Boolean(gps) },
    { label: 'Describe', done: charCount >= MIN_TEXT_LENGTH },
    { label: 'Submit', done: false },
  ];

  return (
    <div className="grid gap-5" aria-busy={busy}>
      {/* [B] 步骤指示 */}
      <ol className="quest-card flex flex-wrap items-center gap-x-2 gap-y-2 px-4 py-3 text-xs sm:px-6">
        {steps.map((step, index) => (
          <li key={step.label} className="flex items-center gap-2">
            <span
              className={`grid h-6 w-6 place-items-center rounded-pill font-num font-bold ${
                step.done ? 'bg-success/15 text-success' : 'bg-brand-50 text-brand-600'
              }`}
            >
              {step.done ? '✓' : index + 1}
            </span>
            <span className={step.done ? 'text-ink-900' : 'text-ink-600'}>{step.label}</span>
            {index < steps.length - 1 && <span className="ml-2 text-ink-400">→</span>}
          </li>
        ))}
      </ol>

      {/* 四态之一：提交中 loading（上传 / 建单） */}
      {busy && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-md border border-brand-500/20 bg-brand-50 px-4 py-3 text-sm text-ink-900"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500/30 border-t-brand-500" />
          {phase === 'uploading'
            ? 'Uploading your live photo… please keep this page open.'
            : 'Submitting proof and running verification…'}
        </div>
      )}

      {/* 四态之一：错误态（网络/上传/业务失败），草稿保留可原地重试 */}
      {submitError && (
        <ErrorState
          title={submitError.title}
          description={submitError.description}
          onRetry={handleSubmit}
          retryLabel="Retry submit"
        />
      )}

      {/* [C][D][E] sm 单列 / md 两列 / lg 三栏 */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <PhotoCapture
            value={photo}
            onChange={(next) => {
              setPhoto(next);
              setFieldErrors((prev) => ({ ...prev, photo: undefined }));
            }}
            disabled={busy}
          />
          {fieldErrors.photo && (
            <p role="alert" className="mt-2 text-xs font-medium text-danger">
              {fieldErrors.photo}
            </p>
          )}
        </div>

        <div className="lg:col-span-4">
          <GpsCapture
            value={gps}
            onChange={(next) => {
              setGps(next);
              setFieldErrors((prev) => ({ ...prev, gps: undefined }));
            }}
            target={taskLocation}
            disabled={busy}
          />
          {fieldErrors.gps && (
            <p role="alert" className="mt-2 text-xs font-medium text-danger">
              {fieldErrors.gps}
            </p>
          )}
        </div>

        <div className="lg:col-span-4">
          <section className="quest-card p-5" aria-labelledby="describe-title">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 id="describe-title" className="text-lg font-bold text-ink-900">
                <span className="mr-2 text-brand-500">3.</span> Describe it
              </h2>
              <span
                className={`font-num text-xs font-bold ${
                  charCount >= MIN_TEXT_LENGTH ? 'text-success' : 'text-ink-400'
                }`}
              >
                {charCount}/{MIN_TEXT_LENGTH}
              </span>
            </div>
            <label htmlFor="proof-text" className="sr-only">
              Describe your experience (at least 10 characters)
            </label>
            <textarea
              id="proof-text"
              value={text}
              onChange={(event) => {
                setText(event.target.value.slice(0, MAX_TEXT_LENGTH));
                setFieldErrors((prev) => ({ ...prev, text: undefined }));
              }}
              maxLength={MAX_TEXT_LENGTH}
              rows={7}
              placeholder="What did you see, taste or do? Tell us in at least 10 characters."
              aria-invalid={Boolean(fieldErrors.text) || charCount < MIN_TEXT_LENGTH}
              className={`w-full resize-y rounded-md border bg-surface px-3 py-3 text-sm leading-relaxed text-ink-900 outline-none transition focus:border-brand-500 ${
                fieldErrors.text ? 'border-danger' : 'border-line'
              }`}
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
              <span className={charCount < MIN_TEXT_LENGTH ? 'text-warning' : 'text-success'}>
                {charCount < MIN_TEXT_LENGTH
                  ? 'Add at least 10 characters about your experience.'
                  : 'Looks good — your description meets the minimum.'}
              </span>
              <span className="font-num text-ink-400">{charCount}/{MAX_TEXT_LENGTH}</span>
            </div>
            {fieldErrors.text && (
              <p role="alert" className="mt-2 text-xs font-medium text-danger">
                {fieldErrors.text}
              </p>
            )}
            <p className="mt-4 rounded-md bg-surface-subtle px-3 py-2 text-[11px] leading-relaxed text-ink-600">
              Characters are counted as Unicode characters — Chinese text counts too.
            </p>
          </section>
        </div>
      </div>

      {/* [F] 底部操作：sm 固定底栏（留出底部 Tab 高度），lg 常规排布 */}
      <div className="sticky bottom-16 z-20 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface/95 px-4 py-3 shadow-card backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink-900">
            {ready ? 'Ready to submit' : 'Add a photo, location and 10+ characters'}
          </p>
          <p className="text-xs text-ink-400">
            {draftSaved ? 'Draft saved on this device ✓' : 'Your draft stays on this device.'}
          </p>
        </div>
        <button
          type="button"
          onClick={saveDraft}
          disabled={busy}
          className="quest-btn quest-btn-ghost text-sm disabled:opacity-50"
        >
          Save draft
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!ready || busy}
          className="quest-btn quest-btn-primary text-sm disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Submitting…
            </>
          ) : (
            'Submit proof →'
          )}
        </button>
      </div>
    </div>
  );
}
