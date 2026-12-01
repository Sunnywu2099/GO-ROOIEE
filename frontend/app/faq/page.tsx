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

export default function FaqPage() {
  return (
    <div data-theme="playground" className="bg-rx-paper text-rx-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* HERO */}
      <section className="border-b-2 border-rx-ink bg-rx-lime py-20 md:py-28">
        <div className="rx-container">
          <p className="rx-eyebrow text-rx-ink/50">QUESTIONS, ANSWERED</p>
          <h1 className="rx-display mt-5 text-[clamp(3rem,8vw,6.5rem)] leading-[.88]">
            Ask away.<br /><span className="text-rx-blue">We&apos;re open.</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-rx-ink/70">
            The short version: it is free, the photo has to be live, the odds are always
            visible, and nothing is tracked until you say yes.
          </p>
          <div className="mt-8 flex flex-wrap gap-2 text-[11px] font-bold text-rx-ink/70">
            {FAQ_GROUPS.map((group) => (
              <a
                key={group.title}
                href={`#${group.title.toLowerCase().replace(/[^a-z]+/g, '-')}`}
                className="rounded-pill border-2 border-rx-ink bg-white px-4 py-2 transition hover:-translate-y-1"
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
            id={group.title.toLowerCase().replace(/[^a-z]+/g, '-')}
            className="scroll-mt-24"
          >
            <div className="mb-7 flex flex-wrap items-center gap-4">
              <span
                className="rx-eyebrow rounded-pill border-2 border-rx-ink px-4 py-2 text-rx-ink"
                style={{ background: group.color }}
              >
                {group.title}
              </span>
              <span className="text-xs font-semibold text-rx-ink/40">
                {group.items.length} questions
              </span>
            </div>

            <div className="space-y-3">
              {group.items.map((item) => (
                <details
                  key={item.q}
                  open
                  className="group rounded-[20px] border-2 border-rx-ink bg-white p-5 md:p-6"
                >
                  <summary className="rx-display flex cursor-pointer list-none items-start gap-4 text-lg leading-snug md:text-xl">
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-rx-ink"
                      style={{ background: group.color }}
                    >
                      Q
                    </span>
                    <span className="flex-1">{item.q}</span>
                    <span aria-hidden className="text-rx-ink/35 transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-4 pl-11 text-sm leading-relaxed text-rx-ink/70 md:text-base">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* STILL CURIOUS */}
      <section className="border-t-2 border-rx-ink bg-rx-ink py-20 text-white">
        <div className="rx-container grid gap-10 md:grid-cols-[1fr_.8fr] md:items-end">
          <div>
            <p className="rx-eyebrow text-rx-lime">STILL CURIOUS?</p>
            <h2 className="rx-display mt-4 text-[clamp(2.2rem,5.6vw,4.6rem)] leading-[.94]">
              The best answer<br />is to <span className="text-rx-coral">go try one.</span>
            </h2>
          </div>
          <div className="flex flex-col gap-3">
            <Link href="/tasks" className="rx-btn rx-btn-lime w-fit">
              Browse quests <span aria-hidden>↗</span>
            </Link>
            <Link href="/about" className="text-sm font-semibold text-white/70 hover:text-rx-lime">
              Read the story behind ROOIEE →
            </Link>
            <Link href="/blindbox" className="text-sm font-semibold text-white/70 hover:text-rx-lime">
              See the Mystery Drop prize pool →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
