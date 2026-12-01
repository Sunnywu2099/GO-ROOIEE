'use client';

/**
 * ROOIEE — MAKE LIFE PLAYABLE.
 * Brand direction: PLAYFUL PREMIUM × COLORFUL DIGITAL PLAYGROUND × EDITORIAL.
 * All motion is compositor-only CSS / IntersectionObserver, zero dependencies.
 */

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CountUp,
  CursorGlow,
  Magnetic,
  Marquee,
  Reveal,
  ScrollProgress,
  TiltCard,
  XpBar,
  useConfetti,
} from '@/components/playground/Motion';
import {
  GeoArch,
  GeoBadge,
  GeoCube,
  GeoRing,
  GeoSpark,
  GeoSphere,
  HeroPlayground,
} from '@/components/playground/Geometry';
import { MOCK_BLIND_PROGRESS, MOCK_TASKS, toDisplayTask } from '@/lib/types';
import { taskApi } from '@/lib/api';
import { track } from '@/lib/analytics';
import { getQuestContent, REWARD_NOTE, REWARD_TIERS } from '@/lib/content';

/* ------------------------------- content ------------------------------- */

const TICKER = [
  { label: 'DISCOVER', color: '#C9F36B' },
  { label: 'PLAY', color: '#7777F7' },
  { label: 'EXPLORE', color: '#FF8A72' },
  { label: 'CONNECT', color: '#F4C96B' },
  { label: 'COLLECT', color: '#F28BBE' },
];

const VALUES = [
  { n: '01', title: 'Curiosity', desc: 'Always stay curious.', color: '#C9F36B', glyph: '✳' },
  { n: '02', title: 'Action', desc: 'Experience more, scroll less.', color: '#FF8A72', glyph: '↗' },
  { n: '03', title: 'Playfulness', desc: 'Never lose the joy of playing.', color: '#83D5F5', glyph: '◉' },
  { n: '04', title: 'Connection', desc: 'Real relationships, shared moments.', color: '#F28BBE', glyph: '∞' },
  { n: '05', title: 'Discovery', desc: 'There is always something new.', color: '#B8A3F5', glyph: '✦' },
  { n: '06', title: 'Optimism', desc: 'Make ordinary days extraordinary.', color: '#F4C96B', glyph: '☀' },
];

const JOURNEY = [
  {
    word: 'DISCOVER',
    color: '#C9F36B',
    title: 'Find something you would never scroll past.',
    desc: 'A hidden bar, a rooftop sunset, a street you have never walked. The city is full of invitations.',
    stat: '1,200+ quests live',
  },
  {
    word: 'PLAY',
    color: '#7777F7',
    title: 'Say yes, then actually go.',
    desc: 'Accept a quest, show up, take a live photo. Five minutes outside beats fifty minutes online.',
    stat: 'avg. 18 min per quest',
  },
  {
    word: 'EXPLORE',
    color: '#FF8A72',
    title: 'Let curiosity redraw your map.',
    desc: 'Every quest nudges you one block further. Familiar streets start feeling brand new.',
    stat: '68 cities & counting',
  },
  {
    word: 'CONNECT',
    color: '#F28BBE',
    title: 'Meet people through things you do.',
    desc: 'Shared experiences make better introductions than shared feeds. The Playground is people.',
    stat: 'crews, not followers',
  },
  {
    word: 'COLLECT',
    color: '#F4C96B',
    title: 'Keep the story, unlock the drop.',
    desc: 'XP, badges and Mystery Drops turn small adventures into a collection that is yours.',
    stat: '96K drops unlocked',
  },
];

// 渐变主视觉保持冻结；分类 / 难度 / 时长由 lib/content.ts 统一供给，避免文案漂移。
const QUEST_TONES = [
  { from: '#FF9D42', to: '#FF8A72' },
  { from: '#7777F7', to: '#B8A3F5' },
  { from: '#83D5F5', to: '#A8E6C2' },
];

const BADGES = [
  { shape: 'hex', color: '#C9F36B', glyph: '✦', name: 'First Steps', rarity: 'COMMON' },
  { shape: 'diamond', color: '#83D5F5', glyph: '◈', name: 'Night Owl', rarity: 'RARE' },
  { shape: 'blob', color: '#F28BBE', glyph: '✿', name: 'Local Legend', rarity: 'EPIC' },
  { shape: 'squircle', color: '#F4C96B', glyph: '★', name: 'World Beyond', rarity: 'LEGENDARY' },
];

const STORIES = [
  {
    title: 'We found a jazz band in a laundromat',
    tag: 'SPONTANEOUS',
    color: '#F28BBE',
    accent: '#E5DDF9',
    emoji: '🎷',
    span: 'md:col-span-2 md:row-span-2',
  },
  { title: 'Sunrise, 6:12am, worth it', tag: 'OUTDOORS', color: '#FF9D42', accent: '#FFE16B', emoji: '🌅', span: '' },
  { title: 'Strangers became a crew', tag: 'CONNECTION', color: '#7777F7', accent: '#83D5F5', emoji: '🤝', span: '' },
  { title: 'The dumpling detour', tag: 'FOOD', color: '#A8E6C2', accent: '#C9F36B', emoji: '🥟', span: '' },
];

const STATS = [
  { to: 42, suffix: 'K+', label: 'PLAYERS' },
  { to: 1200, suffix: '+', label: 'QUESTS LIVE' },
  { to: 68, suffix: '', label: 'CITIES' },
  { to: 96, suffix: 'K', label: 'DROPS UNLOCKED' },
];

/* ---------------------------- journey step ----------------------------- */

function JourneyStep({
  step,
  index,
  onActive,
}: {
  step: (typeof JOURNEY)[number];
  index: number;
  onActive: (index: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) onActive(index);
      },
      { threshold: 0.45, rootMargin: '-18% 0px -38% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [index, onActive]);

  return (
    <div ref={ref} className="min-h-[62vh] py-10 md:min-h-[68vh] md:py-16">
      <Reveal>
        <article
          className="rx-card relative overflow-hidden p-7 md:p-12"
          style={{ background: step.color, borderColor: 'rgba(25,28,35,.14)' }}
        >
          <div className="pointer-events-none absolute -right-10 -top-14 opacity-25">
            <GeoSpark size={220} color="#FFFFFF" />
          </div>
          <span className="rx-eyebrow rounded-full bg-rx-ink px-3 py-1.5 text-white">
            CHAPTER 0{index + 1}
          </span>
          <h3 className="rx-display mt-7 text-[clamp(2.6rem,6vw,5rem)] leading-[.9] text-rx-ink">
            {step.word}
          </h3>
          <p className="mt-6 max-w-lg font-display text-xl font-semibold leading-snug text-rx-ink md:text-2xl">
            {step.title}
          </p>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-rx-ink/75">{step.desc}</p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <span className="rounded-full border-2 border-rx-ink bg-white/70 px-4 py-2 text-xs font-bold text-rx-ink">
              ✦ {step.stat}
            </span>
            <span className="font-display text-5xl font-bold text-rx-ink/20">0{index + 1}</span>
          </div>
        </article>
      </Reveal>
    </div>
  );
}

/* -------------------------------- page --------------------------------- */

export default function HomePage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState(0);
  const onStepActive = useCallback((index: number) => setActiveStep(index), []);
  const { burst, layer } = useConfetti();

  // W6：任务卡片数据源 —— 真实 GET /tasks 前 3 条优先，MOCK_TASKS 作为首屏/降级值
  const [questTasks, setQuestTasks] = useState(MOCK_TASKS.slice(0, 3));
  useEffect(() => {
    let active = true;
    taskApi
      .listTasks({ page: 1, pageSize: 3 })
      .then((result) => {
        if (active && result.items.length > 0) {
          setQuestTasks(
            result.items.slice(0, 3).map((task, index) => toDisplayTask(task, index)),
          );
        }
      })
      .catch(() => {
        /* 首屏保留 MOCK_TASKS，不白屏 */
      });
    return () => {
      active = false;
    };
  }, []);

  const celebrate = (event: ReactMouseEvent<HTMLElement>) => {
    burst(event.clientX, event.clientY);
  };

  const trackLandingClick = (target: string) => {
    track('landing_click', { target });
  };

  const celebrateAndTrack = (target: string) => (event: ReactMouseEvent<HTMLElement>) => {
    celebrate(event);
    track('landing_click', { target });
  };

  const onHeroMove = (event: ReactPointerEvent<HTMLElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `translate3d(${x * 22}px, ${y * 22}px, 0)`;
  };

  const onHeroLeave = () => {
    if (stageRef.current) stageRef.current.style.transform = 'translate3d(0,0,0)';
  };

  const tickerItems = TICKER.flatMap((item) => [
    <span
      key={`${item.label}-pill`}
      className="rx-pill font-display text-lg font-bold md:text-2xl"
      style={{ background: item.color, color: '#191C23' }}
    >
      {item.label}
    </span>,
    <span key={`${item.label}-star`} className="font-display text-2xl text-rx-ink/30">
      ✦
    </span>,
  ]);

  return (
    <div data-theme="playground" className="relative bg-rx-paper text-rx-ink">
      <ScrollProgress />
      <CursorGlow />
      {layer}

      {/* ------------------------------ HERO ------------------------------ */}
      <section
        onPointerMove={onHeroMove}
        onPointerLeave={onHeroLeave}
        className="relative z-10 flex min-h-[calc(100vh-4rem)] items-center overflow-hidden py-14 md:py-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(25,28,35,.085) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        <div className="rx-container grid items-center gap-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="relative z-10">
            <div
              className="rx-pill mb-7 border-2 border-rx-ink bg-white shadow-[4px_4px_0_#191C23]"
              style={{ animation: 'rx-reveal-up .7s cubic-bezier(.16,1,.3,1) both' }}
            >
              <span className="h-2 w-2 rounded-full bg-rx-coral" />
              <span className="rx-eyebrow">A WORLD BEYOND ORDINARY</span>
            </div>

            <h1 className="rx-display text-[clamp(3.2rem,8.6vw,8rem)] leading-[.86]">
              <span
                className="block"
                style={{ animation: 'rx-reveal-up .85s cubic-bezier(.16,1,.3,1) both' }}
              >
                MAKE LIFE
              </span>
              <span
                className="relative mt-2 block w-fit"
                style={{ animation: 'rx-reveal-up .85s cubic-bezier(.16,1,.3,1) .12s both' }}
              >
                <span
                  aria-hidden
                  className="absolute inset-x-[-3%] bottom-[6%] top-[16%] -rotate-[1.5deg] rounded-[20px] bg-rx-lime"
                />
                <span className="relative">PLAYABLE.</span>
                <GeoSpark
                  size={38}
                  color="#FF8A72"
                  className="rx-float absolute -right-9 -top-5 md:-right-14 md:-top-8"
                />
              </span>
            </h1>

            <p
              className="mt-8 max-w-lg font-display text-lg font-medium leading-snug text-rx-ink/75 md:text-xl"
              style={{ animation: 'rx-reveal-up .9s cubic-bezier(.16,1,.3,1) .24s both' }}
            >
              Discover more. Do more. Live more.
              <span className="mt-2 block text-[15px] font-normal leading-relaxed text-rx-ink/60 md:text-base">
                Life is too interesting to just watch it go by. Stop scrolling through
                other people&apos;s stories and start creating your own.
              </span>
            </p>

            <div
              className="mt-9 flex flex-wrap items-center gap-4"
              style={{ animation: 'rx-reveal-up .9s cubic-bezier(.16,1,.3,1) .36s both' }}
            >
              <Magnetic>
                <Link href="/tasks" onClick={celebrateAndTrack('hero_start_exploring')} className="rx-btn rx-btn-ink">
                  Start exploring <span aria-hidden>↗</span>
                </Link>
              </Magnetic>
              <Magnetic strength={0.18}>
                <Link href="#how" onClick={() => trackLandingClick('hero_how_it_works')} className="rx-btn rx-btn-ghost">
                  See how it works
                </Link>
              </Magnetic>
            </div>

            <div
              className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-rx-ink/15 pt-6 text-xs font-semibold text-rx-ink/55"
              style={{ animation: 'rx-reveal-up .9s cubic-bezier(.16,1,.3,1) .48s both' }}
            >
              <span>✦ Real-world quests</span>
              <span>✦ XP &amp; badges</span>
              <span>✦ Mystery Drops</span>
              <span>✦ A global playground</span>
            </div>
          </div>

          <div
            ref={stageRef}
            role="button"
            tabIndex={0}
            aria-label="Tap the playground for a surprise"
            onClick={celebrate}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                burst(window.innerWidth / 2, window.innerHeight / 2);
              }
            }}
            className="relative z-0 cursor-pointer transition-transform duration-500 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-rx-blue"
          >
            <HeroPlayground />
          </div>
        </div>

        <div className="rx-container relative z-10 mt-8 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[.22em] text-rx-ink/40">
          <span className="inline-block h-8 w-5 rounded-full border-2 border-rx-ink/30" style={{ position: 'relative' }}>
            <span className="rx-float absolute left-1/2 top-1.5 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-rx-ink/50" />
          </span>
          Scroll to enter the playground
        </div>
      </section>

      {/* ----------------------------- TICKER ----------------------------- */}
      <section className="relative z-10 border-y-2 border-rx-ink bg-rx-paper py-5">
        <Marquee items={tickerItems} speed={38} />
        <div className="mt-3">
          <Marquee
            items={tickerItems.map((item, index) => (
              <span key={`rev-${index}`} className="opacity-45">
                {item}
              </span>
            ))}
            reverse
            speed={46}
          />
        </div>
      </section>

      {/* ---------------------------- MANIFESTO --------------------------- */}
      <section className="relative z-10 overflow-hidden bg-rx-ink py-24 text-white md:py-32">
        <div className="pointer-events-none absolute -left-24 top-10 opacity-20">
          <GeoRing size={340} color="#7777F7" thickness={44} />
        </div>
        <div className="pointer-events-none absolute -right-16 bottom-0 opacity-25">
          <GeoArch size={220} color="#C9F36B" />
        </div>
        <div className="rx-grain pointer-events-none absolute inset-0 opacity-20" />

        <div className="rx-container relative grid gap-12 lg:grid-cols-[1.25fr_.75fr] lg:items-end">
          <Reveal>
            <p className="rx-eyebrow mb-8 text-rx-lime">01 / THE BELIEF</p>
            <h2 className="rx-display text-[clamp(2.6rem,6.4vw,6rem)] leading-[.94]">
              Life is too interesting to{' '}
              <span className="text-rx-lime">just watch it go by.</span>
            </h2>
          </Reveal>
          <Reveal delay={140}>
            <p className="text-base leading-relaxed text-white/70">
              A spontaneous trip, a new restaurant, an unfamiliar neighborhood, a
              conversation with a stranger — any of them can become an unforgettable
              memory. ROOIEE turns those small opportunities into playful real-world
              experiences.
            </p>
            <p className="mt-5 font-display text-xl font-semibold text-rx-coral">
              We are a playground for real life.
            </p>
            <Link
              href="/tasks"
              onClick={() => trackLandingClick('manifesto_find_first_quest')}
              className="mt-8 inline-flex items-center gap-2 border-b-2 border-rx-lime pb-1 font-display text-sm font-bold text-rx-lime transition hover:gap-4"
            >
              FIND YOUR FIRST QUEST <span aria-hidden>↗</span>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------- VALUES ----------------------------- */}
      <section className="relative z-10 py-24 md:py-28">
        <div className="rx-container">
          <Reveal>
            <div className="mb-12 flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="rx-eyebrow mb-4 text-rx-ink/45">02 / WHAT WE BELIEVE IN</p>
                <h2 className="rx-display text-[clamp(2.4rem,5.4vw,4.6rem)] leading-[.95]">
                  Six reasons to <span style={{ color: '#7777F7' }}>go outside.</span>
                </h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-rx-ink/55">
                Colorful, not childish. Playful, not chaotic. Human, never corporate.
              </p>
            </div>
          </Reveal>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {VALUES.map((value, index) => (
              <Reveal key={value.title} delay={index * 70} variant="pop">
                <TiltCard className="h-full" max={6} glare={false}>
                  <div
                    className="rx-card flex h-full min-h-[210px] flex-col justify-between overflow-hidden p-6"
                    style={{ background: value.color, borderColor: 'rgba(25,28,35,.12)' }}
                  >
                    <div className="flex items-start justify-between">
                      <span className="rx-eyebrow opacity-60">{value.n}</span>
                      <span className="font-display text-4xl leading-none opacity-80">
                        {value.glyph}
                      </span>
                    </div>
                    <div>
                      <h3 className="rx-display text-3xl leading-none">{value.title}</h3>
                      <p className="mt-2 text-sm font-medium text-rx-ink/70">{value.desc}</p>
                    </div>
                  </div>
                </TiltCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------- JOURNEY ---------------------------- */}
      <section
        id="how"
        className="relative z-10 scroll-mt-16 border-y-2 border-rx-ink bg-white py-20 md:py-24"
      >
        <div className="rx-container">
          <Reveal>
            <p className="rx-eyebrow mb-4 text-rx-ink/45">03 / THE PRODUCT JOURNEY</p>
            <h2 className="rx-display mb-12 text-[clamp(2.4rem,5.6vw,4.8rem)] leading-[.94]">
              DISCOVER <span className="text-rx-ink/25">→</span> PLAY{' '}
              <span className="text-rx-ink/25">→</span> EXPLORE{' '}
              <span className="text-rx-ink/25">→</span> CONNECT{' '}
              <span className="text-rx-ink/25">→</span> COLLECT
            </h2>
          </Reveal>

          <div className="grid gap-10 lg:grid-cols-[.36fr_.64fr]">
            <div className="hidden lg:block">
              <div className="sticky top-28">
                <p className="rx-eyebrow mb-6 text-rx-ink/40">YOU ARE HERE</p>
                <ol className="space-y-3">
                  {JOURNEY.map((step, index) => (
                    <li key={step.word} className="flex items-center gap-4">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border-2 border-rx-ink transition-all duration-500"
                        style={{
                          background: activeStep === index ? step.color : 'transparent',
                          transform: activeStep === index ? 'scale(1.5)' : 'scale(1)',
                        }}
                      />
                      <span
                        className="font-display text-lg font-bold transition-all duration-500"
                        style={{
                          color: activeStep === index ? '#191C23' : 'rgba(25,28,35,.3)',
                          transform: activeStep === index ? 'translateX(6px)' : 'none',
                        }}
                      >
                        {step.word}
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="rx-rail-line mt-8 h-0.5 w-40 opacity-25" />
                <p className="mt-6 max-w-[210px] text-xs leading-relaxed text-rx-ink/45">
                  Every completed quest is a small achievement in a much bigger life adventure.
                </p>
              </div>
            </div>
            <div>
              {JOURNEY.map((step, index) => (
                <JourneyStep key={step.word} step={step} index={index} onActive={onStepActive} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ QUESTS ---------------------------- */}
      <section className="relative z-10 py-24 md:py-28">
        <div className="rx-container">
          <Reveal>
            <div className="mb-12 flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="rx-eyebrow mb-4 text-rx-ink/45">04 / QUESTS NEAR YOU</p>
                <h2 className="rx-display text-[clamp(2.4rem,5.6vw,4.8rem)] leading-[.94]">
                  Small adventures.<br />
                  <span style={{ color: '#FF8A72' }}>Real rewards.</span>
                </h2>
              </div>
              <Link
                href="/tasks"
                onClick={() => trackLandingClick('quests_see_all')}
                className="rx-btn rx-btn-ink"
              >
                See all quests <span aria-hidden>↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-3">
            {questTasks.map((task, index) => {
              const tone = QUEST_TONES[index];
              const content = getQuestContent(task.id, index);
              return (
                <Reveal key={task.id} delay={index * 100} variant="pop">
                  <TiltCard>
                    <Link
                      href={`/tasks/${task.id}`}
                      className="rx-card group block overflow-hidden"
                      aria-label={`View quest: ${task.title}`}
                    >
                      <div
                        className="relative flex h-56 items-center justify-center overflow-hidden"
                        style={{ background: `linear-gradient(135deg, ${tone.from}, ${tone.to})` }}
                      >
                        <span className="text-[7rem] drop-shadow-lg transition-transform duration-700 group-hover:scale-125 group-hover:-rotate-12">
                          {task.emoji}
                        </span>
                        <span className="absolute left-4 top-4 rounded-full border-2 border-rx-ink bg-white px-3 py-1 text-[10px] font-bold tracking-widest text-rx-ink">
                          {content.category}
                        </span>
                        <span className="absolute right-4 top-4 rounded-full bg-rx-ink px-3 py-1 font-display text-xs font-bold text-rx-lime">
                          +{task.reward_points} XP
                        </span>
                        <GeoSpark
                          size={52}
                          color="#FFFFFF"
                          className="absolute -bottom-3 -right-3 opacity-40"
                        />
                      </div>
                      <div className="p-6">
                        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-rx-ink/45">
                          <span>📍 {task.location_name.split(',')[0]}</span>
                          <span className="h-1 w-1 rounded-full bg-rx-ink/30" />
                          <span>{task.distance_km} km</span>
                        </div>
                        <h3 className="rx-display mt-3 text-2xl leading-tight">{task.title}</h3>
                        <div className="mt-6 flex items-center justify-between border-t border-rx-ink/10 pt-4">
                          <span className="text-xs font-semibold text-rx-ink/55">
                            {content.difficulty} · {content.duration} · LIVE PHOTO
                          </span>
                          <span
                            className="grid h-9 w-9 place-items-center rounded-full text-lg transition-transform duration-300 group-hover:translate-x-1"
                            style={{ background: content.accent, color: '#fff' }}
                            aria-hidden
                          >
                            ↗
                          </span>
                        </div>
                      </div>
                    </Link>
                  </TiltCard>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* --------------------------- MYSTERY DROPS ------------------------ */}
      <section className="relative z-10 overflow-hidden border-y-2 border-rx-ink bg-rx-lilac py-24 md:py-28">
        <div className="pointer-events-none absolute -left-20 -top-20 opacity-30">
          <GeoSphere size={260} color="#B8A3F5" />
        </div>
        <div className="rx-container relative grid items-center gap-14 lg:grid-cols-2">
          <Reveal>
            <div className="relative mx-auto grid h-[340px] w-full max-w-[380px] place-items-center">
              <div className="rx-orbit absolute inset-0 grid place-items-center opacity-70">
                <GeoRing size={330} color="#F4C96B" thickness={14} />
              </div>
              <div className="rx-float relative">
                <GeoCube size={168} color="#7777F7" />
              </div>
              <div className="rx-float-alt absolute -bottom-2 -left-2">
                <GeoSphere size={62} color="#FF8A72" />
              </div>
              <div className="rx-float absolute -right-3 -top-4">
                <GeoSpark size={54} color="#C9F36B" />
              </div>
              <span className="absolute bottom-0 rounded-full border-2 border-rx-ink bg-white px-5 py-2 font-display text-xs font-bold shadow-[5px_5px_0_#191C23]">
                WHAT&apos;S INSIDE?
              </span>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <p className="rx-eyebrow mb-5 text-rx-ink/50">05 / THE REWARD</p>
            <h2 className="rx-display text-[clamp(2.6rem,6vw,5.2rem)] leading-[.92]">
              Mystery <span style={{ color: '#7777F7' }}>Drops.</span>
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-rx-ink/70">
              Turn XP into a surprise. Every drop is a little celebration of something
              you actually did — with clear odds, real collectibles, and no endless
              grinding.
            </p>

            <div className="mt-9 rounded-2xl border-2 border-rx-ink bg-white p-5 shadow-[7px_7px_0_#191C23]">
              <XpBar
                value={MOCK_BLIND_PROGRESS.progress_percent}
                color="linear-gradient(90deg,#C9F36B,#7777F7,#FF8A72)"
                label="NEXT DROP"
                caption={`${MOCK_BLIND_PROGRESS.available_points} / ${MOCK_BLIND_PROGRESS.next_tier_points} XP`}
              />
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold text-rx-ink/60">
                {REWARD_TIERS.map((tier) => (
                  <span
                    key={tier.label}
                    className="rounded-full px-3 py-1"
                    style={{ background: tier.color }}
                  >
                    {tier.label} {tier.odds}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-rx-ink/55">{REWARD_NOTE}</p>
            </div>

            <Magnetic>
              <Link
                href="/blindbox"
                onClick={() => trackLandingClick('mystery_open_drop')}
                               className="rx-btn rx-btn-ink mt-8"
              >
                Open a Mystery Drop <span aria-hidden>↗</span>
              </Link>
            </Magnetic>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------ BADGES ---------------------------- */}
      <section className="relative z-10 py-24 md:py-28">
        <div className="rx-container">
          <Reveal>
            <div className="mb-14 text-center">
              <p className="rx-eyebrow mb-4 text-rx-ink/45">06 / COLLECT THE STORY</p>
              <h2 className="rx-display text-[clamp(2.4rem,5.6vw,4.8rem)] leading-[.94]">
                Badges for a life <span style={{ color: '#F28BBE' }}>well played.</span>
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-sm text-rx-ink/55">
                Achievement badges are collectible, shaped, and ranked by rarity.
                They are proof you showed up.
              </p>
            </div>
          </Reveal>

          <div className="grid grid-cols-2 gap-6 md:grid-cols-4 md:gap-4">
            {BADGES.map((badge, index) => (
              <Reveal key={badge.name} delay={index * 110} variant="pop">
                <button
                  type="button"
                  onClick={celebrate}
                  aria-label={`Celebrate the ${badge.name} badge`}
                  className="flex w-full flex-col items-center gap-5 rounded-3xl border-2 border-rx-ink/10 bg-white p-7 transition-transform duration-500 hover:-translate-y-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rx-blue"
                >
                  <div className="rx-float" style={{ animationDelay: `${index * 0.6}s` }}>
                    <GeoBadge shape={badge.shape} color={badge.color} size={96}>
                      {badge.glyph}
                    </GeoBadge>
                  </div>
                  <div className="text-center">
                    <p className="font-display text-base font-bold">{badge.name}</p>
                    <p className="mt-1 text-[10px] font-bold tracking-[.2em] text-rx-ink/40">
                      {badge.rarity}
                    </p>
                  </div>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------- COMMUNITY --------------------------- */}
      <section className="relative z-10 bg-rx-ink py-24 text-white md:py-28">
        <div className="rx-container">
          <Reveal>
            <div className="mb-12 flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="rx-eyebrow mb-4 text-rx-lime">07 / THE PLAYGROUND</p>
                <h2 className="rx-display text-[clamp(2.4rem,5.6vw,4.8rem)] leading-[.94]">
                  Real people.<br />Real <span className="text-rx-coral">stories.</span>
                </h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-white/55">
                Authentic, spontaneous, human. The best moments are the ones nobody staged.
              </p>
            </div>
          </Reveal>

          {/* Photography slots: swap the gradient blocks for editorial imagery
              when licensed lifestyle photography is available (Brief §09). */}
          <div className="grid auto-rows-[190px] grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {STORIES.map((story, index) => (
              <Reveal key={story.title} delay={index * 80} className={story.span}>
                <div
                  className="group relative h-full overflow-hidden rounded-3xl"
                  style={{
                    background: `linear-gradient(140deg, ${story.color}, ${story.accent})`,
                  }}
                >
                  <span className="absolute -bottom-6 -right-4 text-[9rem] leading-none opacity-30 transition-transform duration-700 group-hover:scale-110 group-hover:-rotate-12">
                    {story.emoji}
                  </span>
                  <div className="absolute inset-0 flex flex-col justify-between p-6">
                    <span className="w-fit rounded-full border-2 border-rx-ink bg-white/85 px-3 py-1 text-[10px] font-bold tracking-widest text-rx-ink">
                      {story.tag}
                    </span>
                    <h3 className="rx-display max-w-[16ch] text-xl leading-tight text-rx-ink md:text-2xl">
                      {story.title}
                    </h3>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------ STATS ----------------------------- */}
      <section className="relative z-10 border-b-2 border-rx-ink bg-rx-gold py-20">
        <div className="rx-container">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {STATS.map((stat, index) => (
              <Reveal key={stat.label} delay={index * 90}>
                <div className="border-l-2 border-rx-ink/25 pl-5">
                  <p className="rx-display text-[clamp(2.4rem,5vw,4.4rem)] leading-none">
                    <CountUp to={stat.to} suffix={stat.suffix} />
                  </p>
                  <p className="rx-eyebrow mt-3 opacity-60">{stat.label}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="mt-12 text-center text-xs font-semibold text-rx-ink/50">
            The playground is growing — numbers shown as a directional preview.
          </p>
        </div>
      </section>

      {/* ---------------------------- FINAL CTA --------------------------- */}
      <section className="relative z-10 overflow-hidden py-28 md:py-36">
        <div className="pointer-events-none absolute -right-24 -top-24 opacity-40">
          <GeoSphere size={300} color="#FF8A72" />
        </div>
        <div className="pointer-events-none absolute -bottom-28 -left-20 opacity-40">
          <GeoArch size={260} color="#83D5F5" />
        </div>

        <div className="rx-container relative text-center">
          <Reveal>
            <p className="rx-eyebrow mb-7 text-rx-ink/45">08 / YOUR MOVE</p>
            <h2 className="rx-display mx-auto max-w-5xl text-[clamp(2.8rem,8vw,7.4rem)] leading-[.88]">
              YOUR NEXT STORY<br />
              <span className="relative inline-block">
                <span
                  aria-hidden
                  className="absolute inset-x-[-4%] bottom-[4%] top-[14%] rotate-[1deg] rounded-[22px] bg-rx-blue"
                />
                <span className="relative text-white">STARTS OUTSIDE.</span>
              </span>
            </h2>
            <p className="mx-auto mt-8 max-w-lg font-display text-lg font-medium text-rx-ink/65">
              One small quest is all it takes. The rest is a world beyond ordinary.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <Magnetic>
                <Link href="/login?mode=signup" onClick={celebrateAndTrack('join_playground')} className="rx-btn rx-btn-lime">
                  Join the playground <span aria-hidden>↗</span>
                </Link>
              </Magnetic>
              <Magnetic strength={0.18}>
                <Link href="/tasks" onClick={() => trackLandingClick('final_browse_quests')} className="rx-btn rx-btn-ghost">
                  Browse quests first
                </Link>
              </Magnetic>
            </div>
            <p className="mt-10 text-xs font-semibold uppercase tracking-[.2em] text-rx-ink/35">
              MAKE LIFE PLAYABLE · DISCOVER MORE · DO MORE · LIVE MORE
            </p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
