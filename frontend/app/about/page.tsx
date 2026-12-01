import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ABOUT_INTRO,
  ABOUT_TIMELINE,
  HOW_IT_WORKS,
  TRUST_PILLARS,
} from '@/lib/content';

export const metadata: Metadata = {
  title: 'About ROOIEE — A playground for real life',
  description:
    'Why ROOIEE exists, how the playground works, and the principles that keep it honest, playful and human.',
};

// 纯静态内容页：构建期产出，零客户端 JS、零外部内容服务。
export const dynamic = 'force-static';

const rise = (delay: number) => ({
  animation: `rx-reveal-up .8s cubic-bezier(.16,1,.3,1) ${delay}ms both`,
});

export default function AboutPage() {
  return (
    <div data-theme="playground" className="bg-rx-paper text-rx-ink">
      {/* HERO */}
      <section className="relative overflow-hidden border-b-2 border-rx-ink bg-rx-ink py-24 text-white md:py-32">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border-[40px] border-rx-blue opacity-30"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-rx-coral opacity-30"
          aria-hidden
        />
        <div className="rx-container relative">
          <p className="rx-eyebrow text-rx-lime" style={rise(0)}>
            ABOUT ROOIEE / 01
          </p>
          <h1
            className="rx-display mt-6 text-[clamp(3rem,8vw,7rem)] leading-[.88]"
            style={rise(80)}
          >
            A playground<br />for <span className="text-rx-lime">real life.</span>
          </h1>
          <p
            className="mt-8 max-w-2xl text-base leading-relaxed text-white/70 md:text-lg"
            style={rise(160)}
          >
            Discover more. Do more. Live more. One small quest is all it takes to turn
            an ordinary afternoon into a story you keep.
          </p>
          <div className="mt-10 flex flex-wrap gap-4" style={rise(240)}>
            <Link href="/tasks" className="rx-btn rx-btn-lime">
              Find a quest <span aria-hidden>↗</span>
            </Link>
            <Link
              href="/faq"
              className="rx-btn"
              style={{ border: '1.5px solid #fff', color: '#fff', background: 'transparent' }}
            >
              Read the FAQ
            </Link>
          </div>
        </div>
      </section>

      {/* THE BELIEF */}
      <section className="rx-container py-20 md:py-28">
        <div className="grid gap-12 lg:grid-cols-[.4fr_.6fr]">
          <div>
            <p className="rx-eyebrow text-rx-ink/45">02 / THE BELIEF</p>
            <h2 className="rx-display mt-4 text-[clamp(2.2rem,5vw,4.2rem)] leading-[.95]">
              Why we<br />built this.
            </h2>
          </div>
          <div className="space-y-5">
            {ABOUT_INTRO.map((paragraph) => (
              <p key={paragraph} className="text-base leading-relaxed text-rx-ink/70 md:text-lg">
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-y-2 border-rx-ink bg-white py-20 md:py-28">
        <div className="rx-container">
          <p className="rx-eyebrow text-rx-ink/45">03 / HOW IT WORKS</p>
          <h2 className="rx-display mt-4 text-[clamp(2.2rem,5.6vw,4.8rem)] leading-[.94]">
            Four steps.<span style={{ color: '#7777F7' }}> One afternoon.</span>
          </h2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step) => (
              <Link
                key={step.word}
                href={step.href}
                className="rx-card group flex min-h-[250px] flex-col justify-between p-6"
                style={{ background: step.color, borderColor: 'rgba(25,28,35,.12)' }}
              >
                <div className="flex items-start justify-between">
                  <span className="rx-eyebrow opacity-60">{step.n}</span>
                  <span className="text-xl transition-transform duration-300 group-hover:translate-x-1">
                    ↗
                  </span>
                </div>
                <div>
                  <h3 className="rx-display text-2xl leading-none">{step.word}</h3>
                  <p className="mt-3 font-display text-sm font-semibold leading-snug">
                    {step.title}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-rx-ink/70">{step.body}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* JOURNEY */}
      <section className="rx-container py-20 md:py-28">
        <p className="rx-eyebrow text-rx-ink/45">04 / THE SHAPE OF A QUEST</p>
        <h2 className="rx-display mt-4 text-[clamp(2.2rem,5.6vw,4.8rem)] leading-[.94]">
          A small<br /><span style={{ color: '#FF8A72' }}>arc.</span>
        </h2>
        <div className="mt-12 grid gap-4 md:grid-cols-4">
          {ABOUT_TIMELINE.map((item, index) => (
            <div
              key={item.phase}
              className="rounded-[24px] border-2 border-rx-ink p-6"
              style={{ background: item.color }}
            >
              <p className="rx-eyebrow opacity-60">0{index + 1}</p>
              <h3 className="rx-display mt-3 text-2xl leading-none">{item.phase}</h3>
              <p className="mt-3 text-sm leading-relaxed text-rx-ink/75">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST */}
      <section className="border-y-2 border-rx-ink bg-rx-lilac py-20 md:py-28">
        <div className="rx-container">
          <p className="rx-eyebrow text-rx-ink/50">05 / HOW WE KEEP IT HONEST</p>
          <h2 className="rx-display mt-4 text-[clamp(2.2rem,5.6vw,4.8rem)] leading-[.94]">
            Playful, <span style={{ color: '#7777F7' }}>not careless.</span>
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {TRUST_PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-[24px] border-2 border-rx-ink bg-white p-7"
              >
                <div className="flex items-start gap-4">
                  <span
                    className="rx-eyebrow grid h-10 w-10 shrink-0 place-items-center rounded-full text-rx-ink"
                    style={{ background: pillar.color }}
                  >
                    {pillar.n}
                  </span>
                  <div>
                    <h3 className="rx-display text-xl leading-tight">{pillar.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-rx-ink/65">{pillar.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="rx-container py-24 text-center md:py-32">
        <p className="rx-eyebrow text-rx-ink/45">06 / YOUR MOVE</p>
        <h2 className="rx-display mx-auto mt-5 max-w-4xl text-[clamp(2.6rem,7vw,6rem)] leading-[.9]">
          YOUR NEXT STORY<br />
          <span className="text-rx-blue">STARTS OUTSIDE.</span>
        </h2>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <Link href="/tasks" className="rx-btn rx-btn-ink">
            Browse quests <span aria-hidden>↗</span>
          </Link>
          <Link href="/login?mode=signup" className="rx-btn rx-btn-lime">
            Join the playground
          </Link>
        </div>
        <p className="mt-12 text-xs font-bold uppercase tracking-[.2em] text-rx-ink/35">
          MAKE LIFE PLAYABLE · DISCOVER MORE · DO MORE · LIVE MORE
        </p>
      </section>
    </div>
  );
}
