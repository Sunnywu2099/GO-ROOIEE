import type { Metadata } from 'next';
import Link from 'next/link';
import { FAQ_GROUPS } from '@/lib/content';

export const metadata: Metadata = {
  title: 'FAQ — ROOIEE',
  description:
    'Everything about quests, live-photo proof, XP, Mystery Drops, privacy and safety on ROOIEE.',
};

// 纯静态内容页：原生 <details> 折叠，零客户端 JS、零外部内容服务。
export const dynamic = 'force-static';

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_GROUPS.flatMap((group) =>
    group.items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  ),
};

const anchor = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, '-');

export default function FaqPage() {
  return (
    <div data-theme="editorial" className="ed-ground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* HERO */}
      <section className="relative border-b-2 border-[var(--ed-ink)]">
        <div className="rx-container relative py-20 md:py-28">
          <p className="ed-eyebrow">QUESTIONS, ANSWERED / 01</p>
          <h1 className="ed-display mt-7 text-[clamp(3.2rem,8.6vw,7rem)]">
            <span className="ed-display-light block">Ask away.</span>
            <span className="block"><span className="ed-highlight">We&apos;re open.</span></span>
          </h1>
          <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-[var(--ed-ink-2)] md:text-base">
            The short version: it is free, the photo has to be live, the odds are always
            visible, and nothing is tracked until you say yes.
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            {FAQ_GROUPS.map((group) => (
              <a
                key={group.title}
                href={`#${anchor(group.title)}`}
                className="ed-tag transition-colors hover:border-[var(--ed-ink)] hover:text-[var(--ed-ink)]"
              >
                {group.title}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* GROUPS */}
      <div className="rx-container space-y-16 py-16 md:py-24">
        {FAQ_GROUPS.map((group) => (
          <section
            key={group.title}
            id={anchor(group.title)}
            className="scroll-mt-24"
          >
            <div className="mb-7 flex flex-wrap items-center gap-4 border-b-2 border-[var(--ed-ink)] pb-4">
              <span className="ed-tag ed-tag-acid">{group.title}</span>
              <span className="ed-num">{group.items.length} QUESTIONS</span>
            </div>

            <div className="border-t border-[var(--ed-line)]">
              {group.items.map((item) => (
                <details
                  key={item.q}
                  open
                  className="group border-b border-[var(--ed-line)]"
                >
                  <summary className="flex cursor-pointer list-none items-start gap-4 py-5 font-display text-lg font-bold leading-snug md:text-xl">
                    <span
                      className="ed-tag ed-tag-acid grid h-7 w-7 shrink-0 place-items-center !px-0 !text-xs"
                      aria-hidden
                    >
                      Q
                    </span>
                    <span className="flex-1">{item.q}</span>
                    <span aria-hidden className="text-[var(--ed-ink-3)] transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="ml-11 max-w-3xl pb-5 text-sm leading-relaxed text-[var(--ed-ink-2)] md:text-base">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* STILL CURIOUS */}
      <section className="border-y-2 border-[var(--ed-ink)] bg-[var(--ed-ink)] py-20 text-[var(--ed-paper)]">
        <div className="rx-container grid gap-10 md:grid-cols-[1fr_.8fr] md:items-end">
          <div>
            <p className="ed-num !text-[var(--ed-acid)]">STILL CURIOUS?</p>
            <h2 className="ed-display mt-4 text-[clamp(2.2rem,5.6vw,4.6rem)]">
              The best answer<br />is to <span className="ed-display-light">go try one.</span>
            </h2>
          </div>
          <div className="flex flex-col gap-3">
            <Link href="/tasks" className="ed-btn ed-btn-solid w-fit !border-[var(--ed-acid)]">
              Browse quests <span aria-hidden>↗</span>
            </Link>
            <Link href="/about" className="text-sm font-semibold text-[var(--ed-paper)]/70 transition-colors hover:text-[var(--ed-acid)]">
              Read the story behind ROOIEE →
            </Link>
            <Link href="/blindbox" className="text-sm font-semibold text-[var(--ed-paper)]/70 transition-colors hover:text-[var(--ed-acid)]">
              See the Mystery Drop prize pool →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
