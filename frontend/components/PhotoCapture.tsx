'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  computeSha256,
  toUploadContentType,
  type PhotoProof,
} from '@/lib/submission';

interface PhotoCaptureProps {
  value: PhotoProof | null;
  onChange: (value: PhotoProof | null) => void;
  disabled?: boolean;
}

/**
 * P-05 [C] 实时拍照区（对齐 02 §4.4 / §5.2）。
 * 浏览器 API：input[type=file] → ObjectURL 预览 → Web Crypto SHA-256。
 * 降级：类型不支持 / crypto.subtle 不可用 → 内联友好文案，不阻断其他表单项。
 */
export default function PhotoCapture({
  value,
  onChange,
  disabled = false,
}: PhotoCaptureProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // 允许重复选择同一张照片
    if (!file || disabled) return;

    const contentType = toUploadContentType(file);
    if (!contentType) {
      setError('Only JPG, PNG or HEIC photos are supported. Please take a new photo.');
      onChange(null);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const sha256 = await computeSha256(file);
      if (!mountedRef.current) return;
      const previewUrl = URL.createObjectURL(file);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = previewUrl;
      onChange({
        file,
        previewUrl,
        sha256,
        contentType,
        sizeBytes: file.size,
        name: file.name,
      });
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not prepare this photo. Please try again.',
      );
      onChange(null);
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  };

  const clearPhoto = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setError(null);
    onChange(null);
  };

  return (
    <section className="quest-card p-5" aria-labelledby="photo-title" aria-busy={busy}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="photo-title" className="text-lg font-bold text-ink-900">
          <span className="mr-2 text-brand-500">1.</span> Snap a live photo
        </h2>
        {value && (
          <span className="quest-chip !bg-success/10 !text-success">Ready</span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={handleFile}
        disabled={disabled || busy}
        aria-label="Take or choose a photo"
      />

      {value ? (
        <div className="space-y-3">
          <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-surface-subtle">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value.previewUrl}
              alt="Questly live photo preview"
              className="h-full w-full object-cover"
            />
            <span className="absolute bottom-2 right-2 rounded-pill bg-white/85 px-2.5 py-1 text-[10px] font-bold text-ink-900 backdrop-blur">
              {(value.sizeBytes / 1024).toFixed(0)} KB
            </span>
          </div>
          <p className="truncate text-xs text-ink-600" title={value.name}>
            📎 {value.name}
          </p>
          <p className="font-num text-[11px] text-ink-400" title={value.sha256}>
            SHA-256 · {value.sha256.slice(0, 20)}…
          </p>
          {!disabled && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="quest-btn quest-btn-ghost w-full text-sm"
            >
              ↻ Retake photo
            </button>
          )}
        </div>
      ) : (
        <div className="grid min-h-[220px] place-items-center rounded-md border-2 border-dashed border-line bg-surface-subtle px-4 py-8 text-center">
          <div>
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-pill bg-brand-50 text-3xl">
              📷
            </div>
            <p className="text-sm font-bold text-ink-900">
              {busy ? 'Preparing your photo…' : 'No photo yet'}
            </p>
            <p className="mx-auto mt-2 max-w-[260px] text-xs leading-relaxed text-ink-600">
              {busy
                ? 'Calculating the image fingerprint (SHA-256).'
                : 'Take a live photo at the quest location to continue.'}
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || busy}
              className="quest-btn quest-btn-primary mt-5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Preparing…
                </>
              ) : (
                '📷 Take photo now'
              )}
            </button>
          </div>
        </div>
      )}

      {/* 真实拍照硬提醒：02 §5.2「旧图 / 非实时拍照」口径前置，减少无效提交 */}
      <p className="mt-4 rounded-md bg-warning/10 px-3 py-2 text-xs leading-relaxed text-ink-600">
        ⚠ Take a new photo now — uploaded/old images aren&apos;t accepted. EXIF time must be
        after you accepted this quest.
      </p>

      {error && (
        <p role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
