import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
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
  animationDelay: `${delay}ms`,
});

export default function AboutPage() {
  return (
    <div data-theme="editorial" className="ed-ground">
      {/* HERO — typography-led, paper ground */}
      <section className="relative border-b-2 border-[var(--ed-ink)]">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[38%] lg:block" aria-hidden>
          <Image
            src="/images/hero-explore.jpg"
            alt=""
            fill
            sizes="38vw"
            className="object-cover opacity-20 grayscale"
          />
          <span className="absolute inset-0 bg-gradient-to-r from-[var(--ed-paper)] via-transparent to-transparent" />
        </div>
        <div className="rx-container relative py-20 md:py-28">
          <div className="ed-enter" style={rise(0)}>
            <p className="ed-eyebrow">ABOUT ROOIEE / 01</p>
          </div>
          <h1
            className="ed-display ed-enter mt-7 text-[clamp(3.2rem,8.6vw,7.4rem)]"
            style={rise(80)}
          >
            <span className="ed-display-light block">A playground</span>
            <span className="block">for <span className="ed-highlight">real life.</span></span>
          </h1>
          <div className="ed-enter mt-9" style={rise(160)}>
            <p className="max-w-2xl font-display text-lg font-semibold leading-snug md:text-xl">
              Discover more. Do more. Live more.
            </p>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[var(--ed-ink-2)]">
              One small quest is all it takes to turn an ordinary afternoon into a story you keep.
            </p>
          </div>
          <div className="ed-enter mt-10 flex flex-wrap gap-3" style={rise(240)}>
            <Link href="/tasks" className="ed-btn ed-btn-solid">
              Find a quest <span aria-hidden>↗</span>
            </Link>
            <Link href="/faq" className="ed-btn ed-btn-line">
              Read the FAQ
            </Link>
          </div>
        </div>
        <span
          className="ed-watermark pointer-events-none absolute -right-2 bottom-[-3rem] hidden text-[clamp(10rem,22vw,18rem)] lg:block"
          aria-hidden
        >
          R
        </span>
      </section>

      {/* THE BELIEF */}
      <section className="rx-container py-20 md:py-28">
        <div className="grid gap-12 lg:grid-cols-[.4fr_.6fr] lg:gap-20">
          <div>
            <p className="ed-eyebrow">02 / THE BELIEF</p>
            <h2 className="ed-display mt-5 text-[clamp(2.4rem,5.6vw,4.8rem)]">
              Why we<br /><span className="ed-display-light">built this.</span>
            </h2>
            {/* brand object · 3D prism illustration */}
            <div className="ed-card relative mt-9 hidden aspect-[4/3] overflow-hidden lg:block">
              <Image
                src="/images/brand-prism.png"
                alt="ROOIEE 棱晶盲盒 3D 品牌插画"
                fill
                sizes="30vw"
                className="object-cover"
              />
              <span className="ed-tag ed-tag-acid absolute bottom-3 left-3">OBJECT / 01</span>
            </div>
          </div>
          <div className="space-y-5">
            {ABOUT_INTRO.map((paragraph) => (
              <p key={paragraph} className="max-w-2xl text-base leading-relaxed text-[var(--ed-ink-2)] md:text-lg">
                {paragraph}
              </p>
            ))}
            <p className="pt-3 font-display text-xl font-semibold">We are a playground for real life.</p>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-y-2 border-[var(--ed-ink)] py-20 md:py-28">
        <div className="rx-container">
          <p className="ed-eyebrow">03 / HOW IT WORKS</p>
          <h2 className="ed-display mt-5 text-[clamp(2.4rem,5.6vw,4.8rem)]">
            Four steps.<span className="ed-display-light"> One afternoon.</span>
          </h2>
          <div className="mt-12 grid gap-5 border-t border-[var(--ed-line)] sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((step) => (
              <Link
                key={step.word}
                href={step.href}
                className="ed-card group flex min-h-[260px] flex-col justify-between border-t-0 p-6"
              >
                <div className="flex items-start justify-between">
                  <span className="ed-num">{step.n}</span>
                  <span className="text-lg text-[var(--ed-ink-3)] transition-transform duration-300 group-hover:translate-x-1" aria-hidden>
                    ↗
                  </span>
                </div>
                <div>
                  <h3 className="ed-display text-3xl">{step.word}</h3>
                  <p className="mt-4 font-display text-sm font-semibold leading-snug">{step.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ed-ink-2)]">{step.body}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* JOURNEY */}
      <section className="rx-container py-20 md:py-28">
        <p className="ed-eyebrow">04 / THE SHAPE OF A QUEST</p>
        <h2 className="ed-display mt-5 text-[clamp(2.4rem,5.6vw,4.8rem)]">
          A small <span className="ed-display-light">arc.</span>
        </h2>
        <div className="mt-12 grid gap-4 md:grid-cols-4">
          {ABOUT_TIMELINE.map((item, index) => (
            <div key={item.phase} className="border-t-2 border-[var(--ed-ink)] pt-5">
              <p className="ed-num">0{index + 1}</p>
              <h3 className="ed-display mt-3 text-2xl">{item.phase}</h3>
              <p className="mt-3 text-sm leading-relaxed text-[var(--ed-ink-2)]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST */}
      <section className="border-y-2 border-[var(--ed-ink)] py-20 md:py-28">
        <div className="rx-container">
          <p className="ed-eyebrow">05 / HOW WE KEEP IT HONEST</p>
          <h2 className="ed-display mt-5 text-[clamp(2.4rem,5.6vw,4.8rem)]">
            Playful, <span className="ed-display-light">not careless.</span>
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {TRUST_PILLARS.map((pillar) => (
              <div key={pillar.title} className="ed-card flex items-start gap-5 p-7">
                <span className="ed-tag ed-tag-acid grid h-10 w-10 shrink-0 place-items-center !text-sm">
                  {pillar.n}
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold">{pillar.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ed-ink-2)]">{pillar.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="rx-container py-24 text-center md:py-32">
        <p className="ed-eyebrow">06 / YOUR MOVE</p>
        <h2 className="ed-display mx-auto mt-6 max-w-4xl text-[clamp(2.8rem,7.6vw,6.4rem)]">
          YOUR NEXT STORY<br />
          <span className="ed-display-light">STARTS OUTSIDE.</span>
        </h2>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/tasks" className="ed-btn ed-btn-solid">
            Browse quests <span aria-hidden>↗</span>
          </Link>
          <Link href="/login?mode=signup" className="ed-btn ed-btn-line">
            Join the playground
          </Link>
        </div>
        <p className="ed-num mt-12">
          MAKE LIFE PLAYABLE · DISCOVER MORE · DO MORE · LIVE MORE
        </p>
      </section>
    </div>
  );
}
