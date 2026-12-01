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
    <footer className="relative overflow-hidden border-t-2 border-rx-ink bg-rx-ink pb-16 text-white md:pb-0">
      <div
        className="h-1.5 w-full"
        style={{
          background:
            'linear-gradient(90deg,#C9F36B,#7777F7,#FF8A72,#F4C96B,#F28BBE,#83D5F5)',
        }}
      />
      <div className="pointer-events-none absolute -bottom-24 -right-16 opacity-20">
        <div className="h-64 w-64 rounded-full border-[36px] border-rx-lavender" />
      </div>

      <div className="rx-container relative py-14">
        <div className="grid gap-12 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="rx-eyebrow text-rx-lime">MAKE LIFE PLAYABLE.</p>
            <p className="rx-display mt-4 text-[clamp(2.8rem,7vw,5.5rem)] leading-[.85]">
              ROOIEE
              <span className="ml-3 inline-block h-4 w-4 rounded-full bg-rx-coral align-middle" />
            </p>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/60">
              A world beyond ordinary. Discover more. Do more. Live more.
            </p>
            <Link href="/tasks" className="rx-btn rx-btn-lime mt-8">
              Find a quest <span aria-hidden>↗</span>
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm">
            <div>
              <p className="rx-eyebrow mb-4 text-white/40">PLAYGROUND</p>
              <ul className="space-y-3">
                {NAV.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="font-medium text-white/75 transition-colors hover:text-rx-lime"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="rx-eyebrow mb-4 text-white/40">MORE</p>
              <ul className="space-y-3">
                {LEGAL.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="font-medium text-white/75 transition-colors hover:text-rx-lime"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-white/40">
          <span>© {new Date().getFullYear()} ROOIEE. A playground for real life.</span>
          <span className="font-display font-bold tracking-[.18em] text-white/55">
            DISCOVER · PLAY · EXPLORE · CONNECT · COLLECT
          </span>
        </div>
      </div>
    </footer>
  );
}
