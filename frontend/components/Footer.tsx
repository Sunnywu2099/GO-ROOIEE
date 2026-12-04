import Link from 'next/link';

const NAV = [
  { href: '/tasks', label: 'Explore' },
  { href: '/#how', label: 'How it works' },
  { href: '/blindbox', label: 'Rewards' },
  { href: '/profile', label: 'My XP' },
];

const LEGAL = [
  { href: '/about', label: 'About ROOIEE' },
  { href: '/faq', label: 'FAQ & help' },
  { href: '/faq#privacy-safety', label: 'Privacy & safety' },
  { href: '/profile', label: 'My account' },
];

export default function Footer() {
  return (
    <footer data-theme="editorial" className="relative overflow-hidden border-t-2 border-[var(--ed-ink)] bg-[var(--ed-ink)] pb-16 text-[var(--ed-paper)] md:pb-0">
      <div className="h-1.5 w-full bg-[var(--ed-acid)]" />

      <div className="rx-container relative py-14">
        <div className="grid gap-12 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="ed-num !text-[var(--ed-acid)]">MAKE LIFE PLAYABLE.</p>
            <p className="ed-display mt-4 text-[clamp(2.8rem,7vw,5.5rem)]">
              ROOIEE
              <span className="ml-4 inline-block h-3 w-3 bg-[var(--ed-acid)] align-middle" aria-hidden />
            </p>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[var(--ed-paper)]/60">
              A world beyond ordinary. Discover more. Do more. Live more.
            </p>
            <Link href="/tasks" className="ed-btn mt-8 !border-[var(--ed-acid)] !bg-[var(--ed-acid)] !text-[var(--ed-acid-ink)]">
              Find a quest <span aria-hidden>↗</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm">
            <div>
              <p className="ed-num mb-4 !text-[var(--ed-paper)]/40">PLAYGROUND</p>
              <ul className="space-y-3">
                {NAV.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="font-medium text-[var(--ed-paper)]/75 transition-colors hover:text-[var(--ed-acid)]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="ed-num mb-4 !text-[var(--ed-paper)]/40">MORE</p>
              <ul className="space-y-3">
                {LEGAL.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="font-medium text-[var(--ed-paper)]/75 transition-colors hover:text-[var(--ed-acid)]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ed-paper)]/15 pt-6 text-xs text-[var(--ed-paper)]/40">
          <span>© {new Date().getFullYear()} ROOIEE. A playground for real life.</span>
          <span className="font-display font-bold tracking-[.18em] text-[var(--ed-paper)]/55">
            DISCOVER · PLAY · EXPLORE · CONNECT · COLLECT
          </span>
        </div>
      </div>
    </footer>
  );
}
