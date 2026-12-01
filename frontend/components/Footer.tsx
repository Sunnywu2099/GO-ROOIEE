import Link from 'next/link';

const LINKS = [
  { href: '/profile', label: 'Privacy' },
  { href: '/profile', label: 'Cookie preferences' },
  { href: '/', label: 'Terms' },
];

export default function Footer() {
  return (
    <footer className="border-t border-line bg-surface pb-16 md:pb-0">
      <div className="quest-container flex flex-col items-center justify-between gap-3 py-6 text-xs text-ink-400 sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-pill bg-brand-500 text-[11px] font-heavy text-white">
            Q
          </span>
          <span className="font-medium text-ink-600">ROOIEE</span>
          <span>© {new Date().getFullYear()} ROOIEE</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-5">
          {LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="transition-colors hover:text-brand-500"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
