import Link from 'next/link';

/** 404：静态渲染，零 JS。 */
export default function NotFound() {
  return (
    <div className="rx-container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="rx-eyebrow text-rx-ink/40">404 / OFF THE MAP</span>
      <p
        className="rx-display mt-4 text-[clamp(6rem,20vw,14rem)] leading-none text-rx-ink"
        aria-hidden
      >
        404
      </p>
      <h1 className="rx-display mt-2 text-[clamp(1.8rem,4.5vw,3.2rem)] leading-tight text-rx-ink">
        There&apos;s no quest here. <span style={{ color: '#7777F7' }}>Yet.</span>
      </h1>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-rx-ink/65">
        This corner of the playground does not exist — but plenty of other streets do.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-4">
        <Link href="/tasks" className="rx-btn rx-btn-ink">
          Explore quests <span aria-hidden>↗</span>
        </Link>
        <Link href="/" className="rx-btn rx-btn-ghost">
          Back to home
        </Link>
      </div>
    </div>
  );
}
