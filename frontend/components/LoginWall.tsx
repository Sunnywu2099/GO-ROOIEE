'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

interface LoginWallProps {
  open: boolean;
  onClose: () => void;
  /** 已保存的断点续做路径；不传则从 sessionStorage 读取（由 lib/auth 负责） */
  returnTo?: string;
}

/** 全局登录墙覆盖层（对齐 02 §4.6 / §5.3）：游客浏览不受阻，仅参与动作触发 */
export default function LoginWall({ open, onClose, returnTo }: LoginWallProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    closeRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 保留滚动位置的骨架处理
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const next = encodeURIComponent(returnTo || '/tasks');

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="loginwall-title"
        className="quest-card relative w-full max-w-md p-6 sm:p-8"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close and continue browsing"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-pill text-lg text-ink-400 transition hover:bg-surface-subtle hover:text-ink-900"
        >
          ✕
        </button>

        <div className="mb-5 flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-pill bg-brand-500 font-heavy text-white">
            Q
          </span>
          <span className="text-lg font-heavy text-ink-900">ROOIEE</span>
        </div>

        <h2 id="loginwall-title" className="text-2xl font-heavy leading-tight text-ink-900">
          Sign in to join this quest
        </h2>
        <p className="mt-2 text-sm text-ink-600">
          You can explore every quest as a guest. Sign in only when you are ready to join.
        </p>

        <ul className="my-6 space-y-3 text-sm text-ink-600">
          <li className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-accent-50 text-accent-600">
              🎟️
            </span>
            Save your spot in line
          </li>
          <li className="flex items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-accent-50 text-accent-600">
              ⭐
            </span>
            Earn points &amp; open boxes
          </li>
        </ul>

        <div className="flex flex-col gap-3">
          <Link href={`/login?next=${next}`} className="quest-btn quest-btn-primary w-full">
            Log in
          </Link>
          <Link href={`/login?next=${next}&mode=signup`} className="quest-btn quest-btn-ghost w-full">
            Sign up
          </Link>
        </div>

        <div className="my-5 flex items-center gap-3 text-xs text-ink-400">
          <span className="h-px flex-1 bg-line" />
          or continue as guest
          <span className="h-px flex-1 bg-line" />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-md py-2 text-sm font-medium text-ink-600 transition hover:text-brand-500"
        >
          Continue browsing
        </button>
      </div>
    </div>
  );
}
