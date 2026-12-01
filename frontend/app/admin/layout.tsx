'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import api from '@/lib/api';
import { isAuthenticated } from '@/lib/auth';

const NAV = [
  { href: '/admin/tasks', label: '任务管理', icon: '🧭' },
  { href: '/admin/users', label: '用户管理', icon: '👥' },
  { href: '/admin/points', label: '积分管理', icon: '💎' },
  { href: '/admin/rewards', label: '盲盒奖池', icon: '🎁' },
  { href: '/admin/exports', label: '导出与审计', icon: '📤' },
  { href: '/admin/observability', label: '可观测', icon: '📡' },
];

type Access = 'checking' | 'allowed' | 'denied';

/** 运营后台框架：顶部校验 admin 角色，非 admin 直接显示无权限提示 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [access, setAccess] = useState<Access>('checking');

  useEffect(() => {
    if (!isAuthenticated()) {
      setAccess('denied');
      return;
    }
    void api
      .me()
      .then((user) => setAccess(user.role === 'admin' ? 'allowed' : 'denied'))
      .catch(() => setAccess('denied'));
  }, []);

  return (
    <div data-theme="console" className="min-h-[calc(100vh-9rem)] bg-surface-subtle">
      <div className="quest-container py-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-heavy text-ink-900">运营后台</h1>
            <p className="mt-1 text-xs text-ink-600">ROOIEE Console · 管理员操作区</p>
          </div>
          <Link href="/" className="text-xs font-bold text-brand-600 hover:underline">
            返回前台 →
          </Link>
        </div>

        {access === 'checking' ? (
          <div className="quest-card p-10 text-center text-sm text-ink-400">权限校验中…</div>
        ) : access === 'denied' ? (
          <div className="quest-card mx-auto max-w-lg p-10 text-center">
            <span className="text-4xl">🔒</span>
            <h2 className="mt-4 text-lg font-heavy text-ink-900">无访问权限</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-600">
              运营后台仅对 admin 角色开放。请使用管理员账号登录，或联系管理员为当前账号授予
              admin 角色。
            </p>
            <Link href="/login" className="quest-btn quest-btn-primary mt-6 text-sm">
              前往登录
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-6 md:flex-row">
            <aside className="md:w-52 md:shrink-0">
              <nav className="quest-card flex gap-1 overflow-x-auto p-2 md:flex-col" aria-label="后台导航">
                {NAV.map((item) => {
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition ${
                        active
                          ? 'bg-brand-500 text-white'
                          : 'text-ink-600 hover:bg-brand-50 hover:text-brand-600'
                      }`}
                    >
                      <span aria-hidden>{item.icon}</span>
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              <p className="mt-3 px-2 text-[11px] leading-relaxed text-ink-400">
                所有写操作均记录审计日志，并使用 Idempotency-Key 防重复提交。
              </p>
            </aside>
            <div className="min-w-0 flex-1">{children}</div>
          </div>
        )}
      </div>
    </div>
  );
}
