'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import {
  clearReturnTo,
  getReturnTo,
  sanitizeReturnTo,
  setConsoleGate,
  setTokens,
} from '@/lib/auth';
import { ApiError, api } from '@/lib/api';
import { getUtmSessionId, track } from '@/lib/analytics';
import type { LoginResult } from '@/lib/types';

type Mode = 'login' | 'signup';

interface DemoAccount {
  label: string;
  hint: string;
  email: string;
  password: string;
}

/** Local-preview accounts created by backend/scripts/seed_demo.py. */
const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Explorer',
    hint: 'Blindbox · points',
    email: 'demo@rooiee.com',
    password: 'Rooiee2026!!',
  },
  {
    label: 'Ops admin',
    hint: 'Admin console',
    email: 'admin@rooiee.com',
    password: 'Rooiee2026!!',
  },
];

function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Cannot reach the ROOIEE API. Make sure the backend is running on port 8000.';
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<Mode>(
    searchParams.get('mode') === 'signup' ? 'signup' : 'login',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const finishLogin = (result: LoginResult) => {
    const target = sanitizeReturnTo(
      result.redirect_to || getReturnTo() || searchParams.get('next'),
    );
    clearReturnTo();
    setTokens(result.access_token, result.refresh_token);
    // UX gate only — real admin checks are server-side on every admin API.
    if (result.user?.role === 'admin') setConsoleGate();
    router.push(target);
    router.refresh();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (mode === 'login' && password.length < 8) {
      setError('Email or password is incorrect.');
      return;
    }
    if (mode === 'signup' && password.length < 12) {
      setError('Use at least 12 characters for your password.');
      return;
    }

    setLoading(true);
    const isSignup = mode === 'signup';
    try {
      const target = sanitizeReturnTo(getReturnTo() || searchParams.get('next'));
      if (isSignup) {
        await api.register({
          email,
          password,
          redirect_to: target,
          utm_session_id: getUtmSessionId(),
        });
      }
      const result = await api.login({ email, password, redirect_to: target });
      if (isSignup) track('register_completed');
      finishLogin(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  };

  const loginAs = async (account: DemoAccount) => {
    setError('');
    setLoading(true);
    try {
      const result = await api.login({
        email: account.email,
        password: account.password,
      });
      finishLogin(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
  };

  return (
    <div data-theme="editorial" className="ed-ground flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2">
          <span className="grid h-9 w-9 place-items-center bg-[var(--ed-acid)] font-display text-lg font-bold text-[var(--ed-acid-ink)]">
            R
          </span>
          <span className="font-display text-lg font-bold tracking-[-.05em] text-[var(--ed-ink)]">ROOIEE</span>
        </Link>

        <div className="ed-card p-6 sm:p-8">
          <div className="mb-6 grid grid-cols-2 gap-1 border border-[var(--ed-line)] p-1">
            {(['login', 'signup'] as Mode[]).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => switchMode(value)}
                className={`py-2.5 text-sm font-bold transition ${
                  mode === value
                    ? 'bg-[var(--ed-ink)] text-[var(--ed-paper)]'
                    : 'text-[var(--ed-ink-3)] hover:text-[var(--ed-ink)]'
                }`}
              >
                {value === 'login' ? 'Log in' : 'Sign up'}
              </button>
            ))}
          </div>

          <h1 className="text-2xl font-heavy text-ink-900">
            {mode === 'login' ? 'Welcome back' : 'Start your first quest'}
          </h1>
          <p className="mt-2 text-sm text-ink-600">
            {mode === 'login'
              ? 'Pick up right where you left off.'
              : 'Browse freely — sign up only to join and earn points.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-600">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="explorer@example.com"
                className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-600">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={mode === 'signup' ? 'At least 12 characters' : 'Your password'}
                className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500"
              />
            </label>

            {mode === 'signup' && (
              <div className="rounded-md bg-brand-50 p-3">
                <p className="text-xs text-ink-600">
                  Local preview: email verification is auto-completed, so you can sign
                  in right after signing up. Production requires the emailed link.
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="ed-btn ed-btn-solid w-full disabled:opacity-60"
            >
              {loading ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
            </button>
          </form>

          <div className="mt-6 rounded-md border border-line bg-surface-subtle p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-400">
              One-click local preview
            </p>
            <p className="mt-1 text-xs text-ink-600">
              演示账号已预置任务、积分流水与盲盒订单，登录后即可体验 W5 全链路。
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => void loginAs(account)}
                  disabled={loading}
                  className="rounded-md border border-line bg-surface px-3 py-2.5 text-left transition hover:border-brand-500 disabled:opacity-60"
                >
                  <span className="block text-sm font-bold text-ink-900">{account.label}</span>
                  <span className="block text-xs text-ink-400">{account.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-ink-400">
            Just looking?{' '}
            <Link href="/tasks" className="font-bold text-ink-600 hover:text-brand-500">
              Continue as guest →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  // useSearchParams 需要 Suspense 边界，避免静态渲染期报错
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-sm text-ink-400">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
