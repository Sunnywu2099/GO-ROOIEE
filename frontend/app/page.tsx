import Link from 'next/link';
import ProgressBar from '@/components/ProgressBar';
import TaskCard from '@/components/TaskCard';
import { MOCK_BLIND_PROGRESS, MOCK_TASKS } from '@/lib/types';

// TODO 接真实 API：featured quests 改为 GET /tasks?featured=true（见 lib/api.ts listTasks）
const featured = MOCK_TASKS.slice(0, 3);
const remaining = MOCK_BLIND_PROGRESS.next_tier_points - MOCK_BLIND_PROGRESS.available_points;

const STEPS = [
  {
    n: '1',
    icon: '🧭',
    title: 'Pick a quest',
    desc: 'Browse real-life missions near you — food, views, hidden gems.',
  },
  {
    n: '2',
    icon: '📸',
    title: 'Go & snap',
    desc: 'Show up, take a live photo and check in within 500m.',
  },
  {
    n: '3',
    icon: '🎁',
    title: 'Open a box',
    desc: 'Earn points, then turn them into a surprise blind box.',
  },
];

/** P-01 首页：落地页转化版 data-theme="landing"（对齐 02 §4.1 线框 A~G） */
export default function HomePage() {
  return (
    <div data-theme="landing" className="min-h-screen bg-surface">
      {/* [B][C] HERO：左大字钩子 + 右 9:16 开箱视频占位 */}
      <section className="quest-container grid items-center gap-10 py-12 md:grid-cols-2 md:py-20">
        <div>
          <span className="quest-chip mb-5">NEW · Real-life quests in your city</span>
          <h1 className="max-w-xl text-4xl font-heavy leading-[1.1] tracking-tight text-ink-900 sm:text-5xl lg:text-6xl">
            Turn a 5-min quest into a{' '}
            <span className="text-brand-500">real-life reward</span>
          </h1>
          <p className="mt-5 max-w-lg text-base text-ink-600 sm:text-lg">
            Explore · Snap · Earn. Your next great story starts one quest away.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/tasks"
              className="quest-btn quest-btn-primary bg-cta-gradient px-8 text-base"
              style={{ minHeight: 'var(--btn-height-lg)' }}
            >
              Start exploring →
            </Link>
            <Link
              href="#how"
              className="quest-btn quest-btn-ghost px-8 text-base"
              style={{ minHeight: 'var(--btn-height-lg)' }}
            >
              How it works
            </Link>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[320px]">
          <div className="aspect-[9/16] overflow-hidden rounded-lg bg-gradient-to-b from-brand-100 via-brand-500 to-accent-500 shadow-card">
            <div className="flex h-full flex-col items-center justify-center gap-5 p-6 text-center text-white">
              <span className="text-7xl drop-shadow-lg">🎁</span>
              <span className="text-3xl font-heavy leading-tight">WHAT&apos;S INSIDE?</span>
              <span className="text-sm font-medium opacity-90">
                Open a box after your first quest
              </span>
            </div>
          </div>
          <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 rounded-pill bg-surface px-4 py-2 text-xs font-bold text-brand-600 shadow-card">
            +80 pts · Rare ✦
          </div>
        </div>
      </section>

      {/* [D] 三步说明（锚点 #how） */}
      <section id="how" className="scroll-mt-20 border-y border-line bg-surface py-12">
        <div className="quest-container grid gap-6 md:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.n} className="flex items-start gap-4 rounded-lg p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-brand-50 text-brand-600">
                {step.icon}
              </span>
              <div>
                <p className="text-xs font-heavy text-brand-500">STEP {step.n}</p>
                <h3 className="mt-1 text-lg font-bold text-ink-900">{step.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* [E] 精选任务 x3；接口返空时降级为静态引导卡，不白屏（P-01 空态） */}
      <section className="quest-container py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-heavy text-ink-900 sm:text-3xl">
              Featured quests near you
            </h2>
            <p className="mt-1 text-sm text-ink-600">Small adventures, real rewards.</p>
          </div>
          <Link href="/tasks" className="text-sm font-bold text-brand-600 hover:underline">
            See all quests →
          </Link>
        </div>

        {featured.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        ) : (
          // P-01 空态：精选接口返空 → 隐藏卡片区，展示静态引导卡（不白屏）
          <div className="quest-card flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="text-4xl">🧭</span>
            <h3 className="text-lg font-heavy text-ink-900">New quests are dropping soon</h3>
            <p className="max-w-sm text-sm text-ink-600">
              In the meantime, explore everything happening around you.
            </p>
            <Link href="/tasks" className="quest-btn quest-btn-primary mt-3 text-sm">
              Browse all quests
            </Link>
          </div>
        )}
      </section>

      {/* [F] 盲盒进度条 + CTA */}
      <section className="border-t border-line bg-brand-50/60 py-12">
        <div className="quest-container flex flex-col items-start gap-6 md:flex-row md:items-center">
          <div className="flex-1">
            <h2 className="mb-3 text-xl font-heavy text-ink-900">Your next box is close</h2>
            <ProgressBar
              current={MOCK_BLIND_PROGRESS.available_points}
              target={MOCK_BLIND_PROGRESS.next_tier_points}
              label={`${remaining} more points → free box`}
            />
          </div>
          <Link href="/blindbox" className="quest-btn quest-btn-primary shrink-0">
            🎁 Open blind box
          </Link>
        </div>
      </section>
    </div>
  );
}
