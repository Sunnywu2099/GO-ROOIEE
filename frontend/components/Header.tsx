'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import api from '@/lib/api';
import type { UserRole } from '@/lib/types';
import LoginWall from './LoginWall';

const NAV = [
  { href: '/tasks', label: 'Explore' },
  { href: '/#how', label: 'How it works' },
  { href: '/blindbox', label: 'Rewards' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQ' },
];

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [authed, setAuthed] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);

  // 避免 SSR/CSR hydration 不一致：挂载后再读 localStorage
  useEffect(() => {
    setAuthed(isAuthenticated());
    setMenuOpen(false);
  }, [pathname]);

  // 登录后拉取真实角色，仅 admin 展示运营后台入口；失败时静默降级
  useEffect(() => {
    if (!authed) {
      setRole(null);
      return;
    }
    let active = true;
    void api
      .me()
      .then((user) => {
        if (active) setRole(user.role);
      })
      .catch(() => {
        if (active) setRole(null);
      });
    return () => {
      active = false;
    };
  }, [authed]);

  const openPost = () => {
    if (authed) {
      router.push('/publish');
      return;
    }
    triggerLoginWall({ type: 'post' });
    setWallOpen(true);
  };

  const goProtected = (href: string, intent: 'post' | 'openbox') => {
    if (authed) {
      router.push(href);
      return;
    }
    triggerLoginWall({ type: intent });
    setWallOpen(true);
  };

  return (
    <>
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur transition-colors duration-300 ${
          pathname === '/'
            ? 'border-transparent bg-rx-paper/85'
            : 'border-line bg-surface/95'
        }`}
      >
        <div className="quest-container flex h-16 items-center justify-between gap-4">
          <Link href="/" className="group flex items-center gap-2" aria-label="ROOIEE home">
            <span
              className="grid h-9 w-9 place-items-center rounded-[13px] font-display text-lg font-bold text-rx-ink transition-transform duration-500 group-hover:rotate-12"
              style={{
                background: 'linear-gradient(135deg,#C9F36B,#7777F7 55%,#FF8A72)',
              }}
            >
              R
            </span>
            <span className="font-display text-lg font-bold tracking-[-.05em] text-rx-ink">
              ROOIEE
            </span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`text-sm font-medium transition-colors hover:text-rx-blue ${
                  pathname === item.href
                    ? 'text-rx-blue'
                    : 'text-ink-600'
                }`}
              >
                {item.label}
              </Link>
            ))}
            {authed && (
              <>
                <Link
                  href="/profile#ledger"
                  className={`text-sm font-medium transition-colors hover:text-rx-blue ${
                    pathname === '/profile' ? 'text-rx-blue' : 'text-ink-600'
                  }`}
                >
                  我的积分
                </Link>
                {role === 'admin' && (
                  <Link
                    href="/admin/tasks"
                    className={`text-sm font-medium transition-colors hover:text-rx-blue ${
                      pathname.startsWith('/admin') ? 'text-rx-blue' : 'text-ink-600'
                    }`}
                  >
                    运营后台
                  </Link>
                )}
              </>
            )}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={openPost}
              className="rx-btn rx-btn-ink hidden text-sm sm:inline-flex"
            >
              + Post a quest
            </button>

            {authed ? (
              <Link
                href="/profile"
                className="grid h-10 w-10 place-items-center rounded-full bg-rx-lime text-sm font-bold text-rx-ink ring-2 ring-rx-lime/40 transition hover:ring-rx-blue"
                aria-label="My profile"
              >
                AE
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden text-sm font-medium text-ink-600 transition hover:text-rx-blue sm:inline"
                >
                  Log in
                </Link>
                <Link
                  href="/login?mode=signup"
                  className="quest-btn quest-btn-ghost hidden px-4 text-sm sm:inline-flex"
                >
                  Sign up
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-md text-xl text-ink-600 md:hidden"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className="border-t border-line bg-surface px-4 py-3 md:hidden" aria-label="Mobile navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-md px-3 py-3 text-sm font-medium text-ink-600 hover:bg-brand-50 hover:text-brand-600"
              >
                {item.label}
              </Link>
            ))}
            {authed && (
              <>
                <Link
                  href="/profile#ledger"
                  className="block rounded-md px-3 py-3 text-sm font-medium text-ink-600 hover:bg-brand-50 hover:text-brand-600"
                >
                  我的积分
                </Link>
                {role === 'admin' && (
                  <Link
                    href="/admin/tasks"
                    className="block rounded-md px-3 py-3 text-sm font-medium text-ink-600 hover:bg-brand-50 hover:text-brand-600"
                  >
                    运营后台
                  </Link>
                )}
              </>
            )}
            <button
              type="button"
              onClick={openPost}
              className="rx-btn rx-btn-ink mt-2 w-full text-sm"
            >
              + Post a quest
            </button>
            {!authed && (
              <Link
                href="/login"
                className="mt-2 block rounded-md px-3 py-3 text-center text-sm font-medium text-ink-600"
              >
                Log in / Sign up
              </Link>
            )}
          </nav>
        )}
      </header>

      {/* 移动端底部 Tab（sm/md）：Explore · Rewards · 发布 FAB · Inbox · Me */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Bottom navigation"
      >
        <Link href="/tasks" className="flex flex-col items-center gap-1 py-2 text-[11px] text-ink-600">
          <span className="text-lg">🧭</span>Explore
        </Link>
        <button
          type="button"
          onClick={() => goProtected('/blindbox', 'openbox')}
          className="flex flex-col items-center gap-1 py-2 text-[11px] text-ink-600"
        >
          <span className="text-lg">🎁</span>Rewards
        </button>
        <button
          type="button"
          onClick={openPost}
          className="flex flex-col items-center gap-1 py-2 text-[11px] text-rx-blue"
          aria-label="Post a quest"
        >
          <span className="grid h-9 w-9 place-items-center rounded-full bg-rx-blue text-xl text-white">
            +
          </span>
          Post
        </button>
        <Link href="/profile" className="flex flex-col items-center gap-1 py-2 text-[11px] text-ink-600">
          <span className="text-lg">📥</span>Inbox
        </Link>
        <Link href="/profile" className="flex flex-col items-center gap-1 py-2 text-[11px] text-ink-600">
          <span className="text-lg">👤</span>Me
        </Link>
      </nav>

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </>
  );
}
