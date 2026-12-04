'use client';

/**
 * ROOIEE — MAKE LIFE PLAYABLE.
 * Brand language v4: EDITORIAL FUTURE.
 * Warm paper + ink typography + one acid accent. Type is the hero.
 * Asymmetric grid, hairline rules, hard edges, restrained mask reveals.
 * No neon, no glow, no glass, no particles, no gradient spheres.
 * Data, tracking and navigation logic are intentionally unchanged from W1–W6.
 */

import Link from 'next/link';
import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CountUp,
  Magnetic,
  Marquee,
  Reveal,
  ScrollProgress,
  useConfetti,
} from '@/components/playground/Motion';
import { MOCK_BLIND_PROGRESS, MOCK_TASKS, toDisplayTask } from '@/lib/types';
import { taskApi } from '@/lib/api';
import { track } from '@/lib/analytics';
import { getQuestContent, REWARD_NOTE, REWARD_TIERS } from '@/lib/content';

/* ------------------------------- content ------------------------------- */

const TICKER_WORDS = ['DISCOVER', 'PLAY', 'EXPLORE', 'CONNECT', 'COLLECT'];

const VALUES = [
  { n: '01', title: 'Curiosity', desc: 'Always stay curious.' },
  { n: '02', title: 'Action', desc: 'Experience more, scroll less.' },
  { n: '03', title: 'Playfulness', desc: 'Never lose the joy of playing.' },
  { n: '04', title: 'Connection', desc: 'Real relationships, shared moments.' },
  { n: '05', title: 'Discovery', desc: 'There is always something new.' },
  { n: '06', title: 'Optimism', desc: 'Make ordinary days extraordinary.' },
];

const JOURNEY = [
  {
    word: 'DISCOVER',
    title: 'Find something you would never scroll past.',
    desc: 'A hidden bar, a rooftop sunset, a street you have never walked. The city is full of invitations.',
    stat: '1,200+ quests live',
  },
  {
    word: 'PLAY',
    title: 'Say yes, then actually go.',
    desc: 'Accept a quest, show up, take a live photo. Five minutes outside beats fifty minutes online.',
    stat: 'avg. 18 min per quest',
  },
  {
    word: 'EXPLORE',
    title: 'Let curiosity redraw your map.',
    desc: 'Every quest nudges you one block further. Familiar streets start feeling brand new.',
    stat: '68 cities & counting',
  },
  {
    word: 'CONNECT',
    title: 'Meet people through things you do.',
    desc: 'Shared experiences make better introductions than shared feeds. The Playground is people.',
    stat: 'crews, not followers',
  },
  {
    word: 'COLLECT',
    title: 'Keep the story, unlock the drop.',
    desc: 'XP, badges and Mystery Drops turn small adventures into a collection that is yours.',
    stat: '96K drops unlocked',
  },
];

const BADGES = [
  { shape: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)', glyph: '✦', name: 'First Steps', rarity: 'COMMON' },
  { shape: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)', glyph: '◈', name: 'Night Owl', rarity: 'RARE' },
  { shape: 'circle', glyph: '✿', name: 'Local Legend', rarity: 'EPIC' },
  { shape: 'inset(0 round 34%)', glyph: '★', name: 'World Beyond', rarity: 'LEGENDARY' },
];

const STORIES = [
  { title: 'We found a jazz band in a laundromat', tag: 'SPONTANEOUS', span: 'md:col-span-2 md:row-span-2', img: '/images/story-jazz.jpg', pos: 'center' },
  { title: 'Sunrise, 6:12am, worth it', tag: 'OUTDOORS', span: '', img: '/images/story-sunrise.jpg', pos: 'center' },
  { title: 'Strangers became a crew', tag: 'CONNECTION', span: '', img: '/images/story-friends.jpg', pos: 'center' },
  { title: 'The dumpling detour', tag: 'FOOD', span: '', img: '/images/story-food.jpg', pos: 'center' },
];

const QUEST_COVERS = [
  '/images/quest-city.jpg',
  '/images/quest-bike.jpg',
  '/images/quest-rooftop.jpg',
  '/images/quest-street.jpg',
];

const STATS = [
  { to: 42, suffix: 'K+', label: 'PLAYERS' },
  { to: 1200, suffix: '+', label: 'QUESTS LIVE' },
  { to: 68, suffix: '', label: 'CITIES' },
  { to: 96, suffix: 'K', label: 'DROPS UNLOCKED' },
];

/* ------------------------------ journey step --------------------------- */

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
    <div ref={ref} className="min-h-[56vh] border-t border-[var(--ed-line)] py-10 md:min-h-[60vh] md:py-14">
      <Reveal variant="blur">
        <div className="grid gap-6 md:grid-cols-[80px_1fr] md:gap-10">
          <span className="ed-watermark text-6xl leading-none md:text-7xl">0{index + 1}</span>
          <article>
            <p className="ed-num mb-5">CHAPTER 0{index + 1} / 05</p>
            <h3 className="ed-display text-[clamp(2.6rem,6vw,5.4rem)]">{step.word}</h3>
            <p className="mt-7 max-w-xl font-display text-xl font-semibold leading-snug md:text-2xl">
              {step.title}
            </p>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--ed-ink-2)]">{step.desc}</p>
            <p className="ed-tag ed-tag-acid mt-8 w-fit">✦ {step.stat}</p>
          </article>
        </div>
      </Reveal>
    </div>
  );
}

/* -------------------------------- page --------------------------------- */

export default function HomePage() {
  const watermarkRef = useRef<HTMLDivElement>(null);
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

  // restrained parallax on the hero watermark only — replaced the prism stage
  const onHeroMove = (event: ReactPointerEvent<HTMLElement>) => {
    const el = watermarkRef.current;
    if (!el) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `translate3d(${x * 18}px, ${y * 18}px, 0)`;
  };

  const onHeroLeave = () => {
    if (watermarkRef.current) watermarkRef.current.style.transform = 'translate3d(0,0,0)';
  };

  const tickerSet = (keyPrefix: string) =>
    TICKER_WORDS.flatMap((word) => [
      <span key={`${keyPrefix}-${word}`} className="mx-6 inline-block whitespace-nowrap font-display text-2xl font-bold tracking-[-.04em] md:text-3xl">
        {word}
      </span>,
      <span key={`${keyPrefix}-${word}-mark`} className="inline-block text-[var(--ed-acid)]" aria-hidden>
        ✳
      </span>,
    ]);

  return (
    <div data-theme="editorial" className="ed-ground relative overflow-x-clip">
      <ScrollProgress tone="acid" />
      {layer}

      {/* ------------------------------ HERO ------------------------------ */}
      <section
        onPointerMove={onHeroMove}
        onPointerLeave={onHeroLeave}
        className="relative border-b-2 border-[var(--ed-ink)]"
      >
        <div className="rx-container relative pt-7 md:pt-9">
          {/* editorial meta row */}
          <div className="flex items-center justify-between gap-4 border-b border-[var(--ed-line)] pb-4">
            <span className="ed-num">ROOIEE® &nbsp;/&nbsp; ISSUE 001</span>
            <span className="ed-num hidden sm:inline">A PLAYGROUND FOR REAL LIFE</span>
            <span className="ed-num">EST. 2026</span>
          </div>

          <div className="grid items-center gap-10 py-16 md:py-24 lg:grid-cols-[1.2fr_.8fr] lg:gap-14">
            {/* left — typography-led hero */}
            <div className="relative z-10">
              <div className="ed-enter">
                <span className="ed-tag ed-tag-acid">A WORLD BEYOND ORDINARY</span>
              </div>

              <h1 className="ed-display mt-9 text-[clamp(3.4rem,8.2vw,7.6rem)]">
                <span className="ed-enter block ed-display-light">MAKE LIFE</span>
                <span className="ed-enter block" style={{ animationDelay: '.12s' }}>
                  <span className="ed-highlight ed-highlight-hero">PLAYABLE.</span>
                </span>
              </h1>

              <div className="ed-enter mt-9" style={{ animationDelay: '.24s' }}>
                <p className="max-w-xl font-display text-lg font-semibold leading-snug md:text-xl">
                  Discover more. Do more. Live more.
                </p>
                <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[var(--ed-ink-2)] md:text-base">
                  Life is too interesting to just watch it go by. Stop scrolling through
                  other people&apos;s stories and start creating your own.
                </p>
              </div>

              <div className="ed-enter mt-10 flex flex-wrap items-center gap-3" style={{ animationDelay: '.34s' }}>
                <Magnetic strength={0.18}>
                  <Link href="/tasks" onClick={celebrateAndTrack('hero_start_exploring')} className="ed-btn ed-btn-solid">
                    Start exploring <span aria-hidden>↗</span>
                  </Link>
                </Magnetic>
                <Magnetic strength={0.14}>
                  <Link href="#how" onClick={() => trackLandingClick('hero_how_it_works')} className="ed-btn ed-btn-line">
                    See how it works
                  </Link>
                </Magnetic>
              </div>

              <div className="ed-enter mt-12 flex flex-wrap gap-x-8 gap-y-3 border-t border-[var(--ed-line)] pt-6" style={{ animationDelay: '.44s' }}>
                {['REAL-WORLD QUESTS', 'XP & BADGES', 'MYSTERY DROPS', 'A GLOBAL PLAYGROUND'].map((item) => (
                  <span key={item} className="ed-num">✳ {item}</span>
                ))}
              </div>
            </div>

            {/* right — editorial watermark + live stat sheet */}
            <div className="relative hidden min-h-[420px] lg:block">
              <div
                ref={watermarkRef}
                className="ed-watermark ed-drift pointer-events-none absolute -right-4 top-0 text-[clamp(14rem,24vw,22rem)] transition-transform duration-500 ease-out"
                aria-hidden
              >
                R
              </div>
              <div className="ed-card absolute bottom-0 right-0 w-[290px] p-6">
                <div className="flex items-center justify-between border-b border-[var(--ed-line)] pb-3">
                  <span className="ed-num">NOW PLAYING</span>
                  <span className="ed-tag ed-tag-red">LIVE</span>
                </div>
                <p className="ed-num mt-6">CURRENT QUEST</p>
                <p className="ed-display mt-2 text-3xl leading-[.95]">
                  {questTasks[0]?.title ?? 'Golden Hour Hunt'}
                </p>
                <div className="mt-7 flex items-center justify-between text-xs">
                  <span className="text-[var(--ed-ink-2)]">📍 {questTasks[0]?.location_name?.split(',')[0] ?? 'Marina Green'}</span>
                  <span className="ed-num">+{questTasks[0]?.reward_points ?? 120} XP</span>
                </div>
                <div className="ed-progress mt-4"><span style={{ width: '68%' }} /></div>
                <p className="ed-num mt-3">68% COMPLETE</p>
              </div>
            </div>
          </div>

          {/* scroll cue */}
          <div className="flex items-center gap-3 pb-8">
            <span className="inline-block h-8 w-[1px] bg-[var(--ed-ink)]" />
            <span className="ed-num">SCROLL TO ENTER THE PLAYGROUND ↓</span>
          </div>
        </div>
      </section>

      {/* ----------------------------- TICKER ----------------------------- */}
      <section className="ed-ticker relative py-4">
        <Marquee items={tickerSet('a')} speed={30} />
        <div className="mt-1 opacity-45">
          <Marquee items={tickerSet('b')} reverse speed={38} />
        </div>
      </section>

      {/* ---------------------------- MANIFESTO --------------------------- */}
      <section className="relative py-24 md:py-32">
        <div className="rx-container grid gap-12 lg:grid-cols-[1.15fr_.85fr] lg:items-end lg:gap-20">
          <Reveal variant="blur">
            <p className="ed-eyebrow mb-8">01 / THE BELIEF</p>
            <h2 className="ed-display text-[clamp(2.6rem,6.4vw,6rem)]">
              Life is too interesting to <span className="ed-display-light">just watch it go by.</span>
            </h2>
          </Reveal>
          <Reveal variant="blur" delay={140}>
            <p className="max-w-md text-base leading-relaxed text-[var(--ed-ink-2)]">
              A spontaneous trip, a new restaurant, an unfamiliar neighborhood, a
              conversation with a stranger — any of them can become an unforgettable
              memory. ROOIEE turns those small opportunities into playful real-world
              experiences.
            </p>
            <p className="mt-6 font-display text-xl font-semibold">We are a playground for real life.</p>
            <Link
              href="/tasks"
              onClick={() => trackLandingClick('manifesto_find_first_quest')}
              className="mt-9 inline-flex items-center gap-3 border-b-2 border-[var(--ed-ink)] pb-1 font-display text-sm font-bold transition-[gap] hover:gap-6"
            >
              FIND YOUR FIRST QUEST <span aria-hidden>↗</span>
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ----------------------------- VALUES ----------------------------- */}
      <section className="relative border-t border-[var(--ed-line)] py-20 md:py-24">
        <div className="rx-container">
          <Reveal variant="blur">
            <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="ed-eyebrow mb-4">02 / WHAT WE BELIEVE IN</p>
                <h2 className="ed-display text-[clamp(2.4rem,5.4vw,4.6rem)]">
                  Six reasons to <span className="ed-display-light">go outside.</span>
                </h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-[var(--ed-ink-2)]">
                Colorful, not childish. Playful, not chaotic. Human, never corporate.
              </p>
            </div>
          </Reveal>

          <div className="border-t border-[var(--ed-line)]">
            {VALUES.map((value, index) => (
              <Reveal key={value.title} variant="blur" delay={index * 55}>
                <div className="group grid grid-cols-[56px_1fr] items-baseline gap-4 border-b border-[var(--ed-line)] py-6 transition-colors hover:bg-[var(--ed-paper-hi)] md:grid-cols-[100px_.7fr_1fr] md:gap-8 md:px-4">
                  <span className="ed-num">{value.n}</span>
                  <h3 className="ed-display text-3xl md:text-4xl">{value.title}</h3>
                  <p className="col-start-2 text-sm text-[var(--ed-ink-2)] md:col-start-3 md:text-base">{value.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------- JOURNEY ---------------------------- */}
      <section id="how" className="relative scroll-mt-16 border-y-2 border-[var(--ed-ink)] py-20 md:py-24">
        <div className="rx-container">
          <Reveal variant="blur">
            <p className="ed-eyebrow mb-4">03 / THE PRODUCT JOURNEY</p>
            <h2 className="ed-display mb-14 text-[clamp(2.2rem,5vw,4.2rem)]">
              DISCOVER <span className="text-[var(--ed-line-2)]">→</span> PLAY{' '}
              <span className="text-[var(--ed-line-2)]">→</span> EXPLORE{' '}
              <span className="text-[var(--ed-line-2)]">→</span> CONNECT{' '}
              <span className="text-[var(--ed-line-2)]">→</span> COLLECT
            </h2>
          </Reveal>

          <div className="grid gap-10 lg:grid-cols-[.32fr_.68fr] lg:gap-16">
            <div className="hidden lg:block">
              <div className="sticky top-28">
                <p className="ed-num mb-7">YOU ARE HERE</p>
                <ol className="border-t border-[var(--ed-line)]">
                  {JOURNEY.map((step, index) => (
                    <li
                      key={step.word}
                      className="flex items-center gap-4 border-b border-[var(--ed-line)] py-3 transition-all duration-500"
                      style={{ opacity: activeStep === index ? 1 : 0.38, paddingLeft: activeStep === index ? 10 : 0 }}
                    >
                      <span
                        className="h-2 w-2 shrink-0"
                        style={{ background: activeStep === index ? 'var(--ed-acid)' : 'var(--ed-line-2)' }}
                      />
                      <span className="font-display text-base font-bold">{step.word}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-8 max-w-[210px] text-xs leading-relaxed text-[var(--ed-ink-3)]">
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
      <section className="relative py-20 md:py-24">
        <div className="rx-container">
          <Reveal variant="blur">
            <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="ed-eyebrow mb-4">04 / QUESTS NEAR YOU</p>
                <h2 className="ed-display text-[clamp(2.4rem,5.6vw,4.8rem)]">
                  Small adventures.<br />
                  <span className="ed-display-light">Real rewards.</span>
                </h2>
              </div>
              <Link href="/tasks" onClick={() => trackLandingClick('quests_see_all')} className="ed-btn ed-btn-outline" style={{ border: '1.5px solid var(--ed-ink)', color: 'var(--ed-ink)' }}>
                See all quests <span aria-hidden>↗</span>
              </Link>
            </div>
          </Reveal>

          <div className="grid gap-5 md:grid-cols-3">
            {questTasks.map((task, index) => {
              const content = getQuestContent(task.id, index);
              return (
                <Reveal key={task.id} variant="blur" delay={index * 90}>
                  <Link href={`/tasks/${task.id}`} className="ed-card group flex h-full flex-col" aria-label={`View quest: ${task.title}`}>
                    <div className="relative h-44 overflow-hidden border-b border-[var(--ed-line)] bg-[var(--ed-paper)]">
                      <Image
                        src={QUEST_COVERS[index % QUEST_COVERS.length]}
                        alt=""
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 bg-gradient-to-t from-[rgba(23,22,20,.5)] to-transparent" aria-hidden />
                      <span className="ed-watermark absolute bottom-1 right-3 z-10 text-[7rem] leading-none !text-white/55" aria-hidden>
                        0{index + 1}
                      </span>
                      <span className="ed-tag absolute left-4 top-4 z-10 !border-[var(--ed-paper-hi)] !bg-[var(--ed-paper-hi)]">{content.category}</span>
                      <span className="ed-tag ed-tag-acid absolute bottom-4 left-4 z-10">+{task.reward_points} XP</span>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center gap-3">
                        <span className="ed-num">📍 {task.location_name.split(',')[0]}</span>
                        <span className="h-[3px] w-[3px] bg-[var(--ed-line-2)]" />
                        <span className="ed-num">{task.distance_km} KM</span>
                      </div>
                      <h3 className="ed-display mt-4 text-2xl leading-tight">{task.title}</h3>
                      <div className="mt-auto flex items-center justify-between border-t border-[var(--ed-line)] pt-5">
                        <span className="ed-num">{content.difficulty} · {content.duration} · LIVE PHOTO</span>
                        <span className="grid h-9 w-9 place-items-center border border-[var(--ed-ink)] text-lg transition-transform duration-300 group-hover:translate-x-1" aria-hidden>↗</span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* --------------------------- MYSTERY DROPS ------------------------ */}
      <section className="relative border-y-2 border-[var(--ed-ink)] py-20 md:py-24">
        <div className="rx-container grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
          <Reveal variant="blur">
            <div className="relative border border-[var(--ed-line)] bg-[var(--ed-paper-hi)] p-8 md:p-12">
              <span className="ed-watermark absolute -right-2 -top-6 text-[clamp(10rem,18vw,16rem)]" aria-hidden>?</span>
              <p className="ed-num relative">DROP MECHANIC / 001</p>
              <div className="relative mt-20 flex items-end justify-between border-b-2 border-[var(--ed-ink)] pb-3">
                <span className="ed-display text-[clamp(3rem,8vw,6rem)] leading-none">
                  <CountUp to={MOCK_BLIND_PROGRESS.available_points} />
                </span>
                <span className="ed-num">/ {MOCK_BLIND_PROGRESS.next_tier_points} XP</span>
              </div>
              <div className="ed-progress relative mt-5">
                <span style={{ width: `${MOCK_BLIND_PROGRESS.progress_percent}%` }} />
              </div>
              <p className="ed-num relative mt-4">NEXT DROP · {MOCK_BLIND_PROGRESS.progress_percent}% THERE</p>
            </div>
          </Reveal>

          <Reveal variant="blur" delay={120}>
            <p className="ed-eyebrow mb-5">05 / THE REWARD</p>
            <h2 className="ed-display text-[clamp(2.6rem,6vw,5.2rem)]">
              Mystery <span className="ed-display-light">Drops.</span>
            </h2>
            <p className="mt-7 max-w-md text-base leading-relaxed text-[var(--ed-ink-2)]">
              Turn XP into a surprise. Every drop is a little celebration of something
              you actually did — with clear odds, real collectibles, and no endless
              grinding.
            </p>

            <div className="mt-9 border-t border-[var(--ed-line)] pt-6">
              <p className="ed-num mb-4">DROP ODDS</p>
              <div className="flex flex-wrap gap-2">
                {REWARD_TIERS.map((tier) => (
                  <span key={tier.label} className="ed-tag">{tier.label} {tier.odds}</span>
                ))}
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-[var(--ed-ink-3)]">{REWARD_NOTE}</p>
            </div>

            <Magnetic strength={0.16}>
              <Link href="/blindbox" onClick={() => trackLandingClick('mystery_open_drop')} className="ed-btn ed-btn-solid mt-9">
                Open a Mystery Drop <span aria-hidden>↗</span>
              </Link>
            </Magnetic>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------ BADGES ---------------------------- */}
      <section className="relative py-20 md:py-24">
        <div className="rx-container">
          <Reveal variant="blur">
            <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="ed-eyebrow mb-4">06 / COLLECT THE STORY</p>
                <h2 className="ed-display text-[clamp(2.4rem,5.6vw,4.8rem)]">
                  Badges for a life <span className="ed-display-light">well played.</span>
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[var(--ed-ink-2)]">
                Achievement badges are collectible, shaped, and ranked by rarity.
                They are proof you showed up.
              </p>
            </div>
          </Reveal>

          <div className="grid grid-cols-2 border-l border-t border-[var(--ed-line)] md:grid-cols-4">
            {BADGES.map((badge, index) => (
              <Reveal key={badge.name} variant="blur" delay={index * 80}>
                <button
                  type="button"
                  onClick={celebrate}
                  aria-label={`Celebrate the ${badge.name} badge`}
                  className="group flex h-full w-full flex-col items-start gap-8 border-b border-r border-[var(--ed-line)] p-7 text-left transition-colors hover:bg-[var(--ed-paper-hi)]"
                >
                  <div
                    className="grid h-20 w-20 place-items-center border border-[var(--ed-ink)] transition-transform duration-500 group-hover:rotate-6"
                    style={{ clipPath: badge.shape }}
                  >
                    <span className="font-display text-2xl font-bold">{badge.glyph}</span>
                  </div>
                  <div>
                    <p className="font-display text-base font-bold">{badge.name}</p>
                    <p className="ed-num mt-2">{badge.rarity}</p>
                  </div>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------- COMMUNITY --------------------------- */}
      <section className="relative border-t border-[var(--ed-line)] py-20 md:py-24">
        <div className="rx-container">
          <Reveal variant="blur">
            <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="ed-eyebrow mb-4">07 / THE PLAYGROUND</p>
                <h2 className="ed-display text-[clamp(2.4rem,5.6vw,4.8rem)]">
                  Real people.<br />Real <span className="ed-display-light">stories.</span>
                </h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-[var(--ed-ink-2)]">
                Authentic, spontaneous, human. The best moments are the ones nobody staged.
              </p>
            </div>
          </Reveal>

          {/* Licensed editorial photography (Unsplash License) — Brief §09.
              Ink scrim keeps the type legible and the palette on-brand. */}
          <div className="grid auto-rows-[240px] grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {STORIES.map((story, index) => (
              <Reveal key={story.title} variant="blur" delay={index * 70} className={story.span}>
                <div className="ed-card group relative h-full overflow-hidden border-0">
                  <Image
                    src={story.img}
                    alt={story.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 25vw"
                    className="object-cover transition-transform duration-700 group-hover:scale-105"
                    style={{ objectPosition: story.pos }}
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-[rgba(23,22,20,.9)] via-[rgba(23,22,20,.28)] to-[rgba(23,22,20,.12)]" aria-hidden />
                  <span className="ed-watermark absolute -bottom-6 -right-1 z-10 text-[7rem] leading-none !text-white/40" aria-hidden>
                    0{index + 1}
                  </span>
                  <div className="absolute inset-0 z-10 flex flex-col justify-between p-6">
                    <span className="ed-tag ed-tag-acid w-fit">{story.tag}</span>
                    <h3 className="ed-display max-w-[18ch] text-xl leading-tight text-[var(--ed-paper-hi)] md:text-2xl">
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
      <section className="relative border-y-2 border-[var(--ed-ink)] py-16 md:py-20">
        <div className="rx-container">
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-4">
            {STATS.map((stat, index) => (
              <Reveal key={stat.label} variant="blur" delay={index * 80}>
                <div className="border-l-2 border-[var(--ed-ink)] pl-5">
                  <p className="ed-display text-[clamp(2.6rem,5vw,4.6rem)] leading-none">
                    <CountUp to={stat.to} suffix={stat.suffix} />
                  </p>
                  <p className="ed-num mt-4">{stat.label}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="ed-num mt-12 text-center">
            The playground is growing — numbers shown as a directional preview.
          </p>
        </div>
      </section>

      {/* ---------------------------- FINAL CTA --------------------------- */}
      <section className="relative py-28 md:py-36">
        <div className="rx-container relative text-center">
          <Reveal variant="blur">
            <p className="ed-eyebrow mb-8">08 / YOUR MOVE</p>
            <h2 className="ed-display mx-auto max-w-5xl text-[clamp(2.8rem,8vw,7.4rem)]">
              YOUR NEXT STORY<br />
              <span className="ed-display-light">STARTS OUTSIDE.</span>
            </h2>
            <p className="mx-auto mt-8 max-w-lg font-display text-lg font-medium text-[var(--ed-ink-2)]">
              One small quest is all it takes. The rest is a world beyond ordinary.
            </p>
            <div className="mt-11 flex flex-wrap items-center justify-center gap-3">
              <Magnetic strength={0.18}>
                <Link href="/login?mode=signup" onClick={celebrateAndTrack('join_playground')} className="ed-btn ed-btn-solid">
                  Join the playground <span aria-hidden>↗</span>
                </Link>
              </Magnetic>
              <Magnetic strength={0.14}>
                <Link href="/tasks" onClick={() => trackLandingClick('final_browse_quests')} className="ed-btn ed-btn-line">
                  Browse quests first
                </Link>
              </Magnetic>
            </div>
            <p className="ed-num mt-12">MAKE LIFE PLAYABLE · DISCOVER MORE · DO MORE · LIVE MORE</p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
