'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { isAuthenticated, triggerLoginWall } from '@/lib/auth';
import api from '@/lib/api';
import type { UserRole } from '@/lib/types';
import LoginWall from './LoginWall';
import RooieeMark from './future/RooieeMark';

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
  const isAdmin = pathname.startsWith('/admin');
  // 全站编辑式未来风：后台路径保留中性控制台观感，其余页面统一 editorial。
  const navLink = (active: boolean) =>
    isAdmin
      ? `text-sm font-medium transition-colors ${active ? 'text-ink-900 underline decoration-2 underline-offset-8' : 'text-ink-600 hover:text-ink-900'}`
      : `text-sm font-medium transition-colors ${
          active
            ? 'text-[var(--ed-ink)] underline decoration-2 underline-offset-8'
            : 'text-[var(--ed-ink-2)] hover:text-[var(--ed-ink)]'
        }`;
  const mobileLink = isAdmin
    ? 'block rounded-md px-3 py-3 text-sm font-medium text-ink-600 transition-colors hover:bg-brand-50 hover:text-brand-600'
    : 'block px-3 py-3 text-sm font-medium text-[var(--ed-ink-2)] transition-colors hover:bg-[var(--ed-paper)] hover:text-[var(--ed-ink)]';
  const tabText = isAdmin ? 'text-ink-600' : 'text-[var(--ed-ink-2)]';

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
          isAdmin
            ? 'border-line bg-surface/95'
            : 'border-[var(--ed-line)] bg-[var(--ed-paper)]/92'
        }`}
      >
        <div className="quest-container flex h-16 items-center justify-between gap-4">
          <Link href="/" className="group flex items-center gap-2" aria-label="ROOIEE home">
            <span className="transition-transform duration-500 group-hover:rotate-[18deg]">
              <RooieeMark size={38} variant={isAdmin ? 'color' : 'ink'} />
            </span>
            <span
              className={`font-display text-lg font-bold tracking-[-.05em] ${
                isAdmin ? 'text-ink-900' : 'text-[var(--ed-ink)]'
              }`}
            >
              ROOIEE
            </span>
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className={navLink(pathname === item.href)}>
                {item.label}
              </Link>
            ))}
            {authed && (
              <>
                <Link href="/profile#ledger" className={navLink(pathname === '/profile')}>
                  我的积分
                </Link>
                {role === 'admin' && (
                  <Link href="/admin/tasks" className={navLink(pathname.startsWith('/admin'))}>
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
              className={isAdmin ? 'quest-btn quest-btn-primary hidden text-sm sm:inline-flex' : 'ed-btn ed-btn-solid hidden !min-h-10 !px-5 !text-sm sm:inline-flex'}
            >
              + Post a quest
            </button>

            {authed ? (
              <Link
                href="/profile"
                className={isAdmin
                  ? 'grid h-10 w-10 place-items-center rounded-full bg-rx-lime text-sm font-bold text-rx-ink ring-2 ring-rx-lime/40 transition'
                  : 'grid h-10 w-10 place-items-center border border-[var(--ed-ink)] bg-[var(--ed-acid)] text-sm font-bold text-[var(--ed-acid-ink)] transition hover:bg-[var(--ed-ink)] hover:text-[var(--ed-paper)]'}
                aria-label="My profile"
              >
                AE
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={`hidden text-sm font-medium transition sm:inline ${
                    isAdmin ? 'text-ink-600 hover:text-ink-900' : 'text-[var(--ed-ink-2)] hover:text-[var(--ed-ink)]'
                  }`}
                >
                  Log in
                </Link>
                <Link
                  href="/login?mode=signup"
                  className={isAdmin ? 'quest-btn quest-btn-ghost hidden px-4 text-sm sm:inline-flex' : 'ed-btn ed-btn-line hidden !min-h-10 !px-4 !text-sm sm:inline-flex'}
                >
                  Sign up
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`grid h-10 w-10 place-items-center rounded-md text-xl md:hidden ${
                isAdmin ? 'text-ink-600' : 'text-[var(--ed-ink)]'
              }`}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav className={`border-t px-4 py-3 md:hidden ${isAdmin ? 'border-line bg-surface' : 'border-[var(--ed-line)] bg-[var(--ed-paper)]'}`} aria-label="Mobile navigation">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className={mobileLink}>
                {item.label}
              </Link>
            ))}
            {authed && (
              <>
                <Link href="/profile#ledger" className={mobileLink}>我的积分</Link>
                {role === 'admin' && (
                  <Link href="/admin/tasks" className={mobileLink}>运营后台</Link>
                )}
              </>
            )}
            <button
              type="button"
              onClick={openPost}
              className={isAdmin ? 'quest-btn quest-btn-primary mt-2 w-full text-sm' : 'ed-btn ed-btn-solid mt-2 w-full text-sm'}
            >
              + Post a quest
            </button>
            {!authed && (
              <Link href="/login" className={`${mobileLink} mt-2 text-center`}>
                Log in / Sign up
              </Link>
            )}
          </nav>
        )}
      </header>

      {/* 移动端底部 Tab（sm/md）：Explore · Rewards · 发布 FAB · Inbox · Me */}
      <nav
        className={`fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${
          isAdmin ? 'border-line bg-surface/95' : 'border-[var(--ed-line)] bg-[var(--ed-paper)]/96'
        }`}
        aria-label="Bottom navigation"
      >
        <Link href="/tasks" className={`flex flex-col items-center gap-1 py-2 text-[11px] ${tabText}`}>
          <span className="text-lg">🧭</span>Explore
        </Link>
        <button
          type="button"
          onClick={() => goProtected('/blindbox', 'openbox')}
          className={`flex flex-col items-center gap-1 py-2 text-[11px] ${tabText}`}
        >
          <span className="text-lg">🎁</span>Rewards
        </button>
        <button
          type="button"
          onClick={openPost}
          className={`flex flex-col items-center gap-1 py-2 text-[11px] ${isAdmin ? 'text-ink-900' : 'text-[var(--ed-ink)]'}`}
          aria-label="Post a quest"
        >
          <span
            className="grid h-9 w-9 place-items-center text-xl"
            style={{
              background: isAdmin ? 'var(--brand-500)' : 'var(--ed-acid)',
              color: isAdmin ? '#fff' : 'var(--ed-acid-ink)',
              borderRadius: isAdmin ? undefined : 0,
              boxShadow: 'none',
            }}
          >
            +
          </span>
          Post
        </button>
        <Link href="/profile" className={`flex flex-col items-center gap-1 py-2 text-[11px] ${tabText}`}>
          <span className="text-lg">📥</span>Inbox
        </Link>
        <Link href="/profile" className={`flex flex-col items-center gap-1 py-2 text-[11px] ${tabText}`}>
          <span className="text-lg">👤</span>Me
        </Link>
      </nav>

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </>
  );
}
