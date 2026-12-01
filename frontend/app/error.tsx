'use client';

import Link from 'next/link';

/** 全局错误边界：不接任何外部日志服务，只给可操作的下一步。 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="rx-container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="rx-eyebrow text-rx-ink/40">A LITTLE DETOUR</span>
      <h1 className="rx-display mt-5 text-[clamp(2.6rem,7vw,5.5rem)] leading-[.9] text-rx-ink">
        That page<br /><span style={{ color: '#FF8A72' }}>wandered off.</span>
      </h1>
      <p className="mt-6 max-w-md text-sm leading-relaxed text-rx-ink/65">
        Something went wrong while loading this view. Your quests and points are safe —
        try again, or head back to the playground.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-4">
        <button type="button" onClick={reset} className="rx-btn rx-btn-ink">
          Try again <span aria-hidden>↻</span>
        </button>
        <Link href="/" className="rx-btn rx-btn-ghost">
          Back to home
        </Link>
      </div>
    </div>
  );
}
