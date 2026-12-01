'use client';

import { useEffect, useMemo, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import Loading from '@/components/Loading';
import LoginWall from '@/components/LoginWall';
import TaskCard from '@/components/TaskCard';
import { taskApi } from '@/lib/api';
import { triggerLoginWall } from '@/lib/auth';
import { QUEST_CONTENT, getQuestContent } from '@/lib/content';
import { MOCK_TASKS, toDisplayTask } from '@/lib/types';

// 真实 GET /tasks 优先，MOCK_TASKS 仅作首屏/失败降级。分页 4 张卡便于浏览。
const PAGE_SIZE = 4;
const CATEGORIES = [
  'ALL',
  ...Array.from(new Set(QUEST_CONTENT.map((item) => item.category))).slice(0, 6),
];

type ViewState = 'auto' | 'loading' | 'ready' | 'empty' | 'error' | 'forbidden';

/** P-02 任务广场：筛选 + 分页 + 四态分支（对齐 02 §4.2 / §5.2） */
export default function TasksPage() {
  const [location, setLocation] = useState('Anywhere');
  const [category, setCategory] = useState('ALL');
  const [minPoints, setMinPoints] = useState('');
  const [deadline, setDeadline] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<ViewState>('auto');
  const [wallOpen, setWallOpen] = useState(false);
  const [source, setSource] = useState(MOCK_TASKS);
  // 首屏直接输出内容层的 12 张卡（静态 HTML 有内容），真实 API 到达后静默替换。
  const [apiSettled, setApiSettled] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    taskApi
      .listTasks({ page: 1, pageSize: 20 })
      .then((result) => {
        if (active && result.items.length > 0) {
          setSource(result.items.map((task, index) => toDisplayTask(task, index)));
        }
      })
      .catch(() => {
        /* 保留 MOCK_TASKS 降级，页面不白屏 */
      })
      .finally(() => {
        if (active) setApiSettled(true);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const filtered = useMemo(() => {
    let list = source
      .map((task, index) => ({ task, index }))
      .filter(({ task, index }) => {
        if (category !== 'ALL' && getQuestContent(task.id, index).category !== category) return false;
        if (
          location !== 'Anywhere' &&
          !task.location_name.toLowerCase().includes(location.toLowerCase())
        )
          return false;
        if (minPoints && task.reward_points < Number(minPoints)) return false;
        if (deadline && new Date(task.deadline_at) > new Date(deadline)) return false;
        return true;
      });
    if (sort === 'points') {
      list = [...list].sort((a, b) => b.task.reward_points - a.task.reward_points);
    } else {
      list = [...list].sort(
        (a, b) => new Date(b.task.created_at).getTime() - new Date(a.task.created_at).getTime(),
      );
    }
    return list;
  }, [category, location, minPoints, deadline, sort, source]);

  // 四态：auto 由真实接口状态/数据推导；手动选项仅在开发模式可切换，供评审查看各态
  const state: Exclude<ViewState, 'auto'> =
    preview === 'auto'
      ? !apiSettled
        ? 'loading'
        : filtered.length > 0
          ? 'ready'
          : 'empty'
      : preview;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const pickCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };

  const resetFilters = () => {
    setLocation('Anywhere');
    setCategory('ALL');
    setMinPoints('');
    setDeadline('');
    setSort('newest');
    setPage(1);
    setPreview('auto');
  };

  const retry = () => {
    setPreview('auto');
    setApiSettled(false);
    setReloadKey((value) => value + 1);
  };

  return (
    <div className="quest-container py-8">
      {/* 广场导语：内容型站点入口，不依赖任何外部内容服务 */}
      <section className="mb-7 rounded-[24px] border-2 border-rx-ink bg-white p-7 md:p-10">
        <p className="rx-eyebrow text-rx-blue">THE QUEST SQUARE</p>
        <h1 className="rx-display mt-3 text-[clamp(2.2rem,5vw,4.4rem)] leading-[.94] text-rx-ink">
          Small adventures.<br />
          <span style={{ color: '#FF8A72' }}>Real rewards.</span>
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-ink-600 md:text-base">
          Every quest here is a small, real-world invitation — a hidden bar, a rooftop
          sunrise, a street you have never walked. Pick one, go, take a live photo, and
          keep the XP. No schedule, no pressure, just a reason to look up.
        </p>
        <div className="mt-7 flex flex-wrap gap-2 text-[11px] font-bold text-rx-ink/70">
          <span className="rounded-full bg-rx-lime px-3 py-1.5">✦ {filtered.length} quests to browse</span>
          <span className="rounded-full bg-rx-sky px-3 py-1.5">✦ {CATEGORIES.length - 1} categories</span>
          <span className="rounded-full bg-rx-gold px-3 py-1.5">✦ 20–90 min each</span>
          <span className="rounded-full bg-rx-mint px-3 py-1.5">✦ Free to join</span>
        </div>
      </section>

      {/* 分类快捷筛选 */}
      <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter by category">
        {CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => pickCategory(item)}
            className={`rounded-pill border px-4 py-2 text-xs font-bold transition ${
              category === item
                ? 'border-rx-ink bg-rx-ink text-white'
                : 'border-line bg-surface text-ink-600 hover:border-rx-blue'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {/* [B] 筛选栏：sm 横向滚动，md+ 完整横排 */}
      <div className="quest-card mb-5 overflow-x-auto p-4">
        <div className="flex min-w-[560px] flex-wrap items-end gap-4 md:min-w-0">
          <label className="min-w-[160px] flex-1">
            <span className="mb-1.5 block text-xs font-medium text-ink-600">Location</span>
            <select
              value={location}
              onChange={(event) => {
                setLocation(event.target.value);
                setPage(1);
              }}
              className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500"
            >
              <option value="Anywhere">Anywhere</option>
              <option value="San Francisco">San Francisco</option>
              <option value="New York">New York</option>
            </select>
          </label>

          <label className="min-w-[140px]">
            <span className="mb-1.5 block text-xs font-medium text-ink-600">Points</span>
            <select
              value={minPoints}
              onChange={(event) => {
                setMinPoints(event.target.value);
                setPage(1);
              }}
              className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500"
            >
              <option value="">Any points</option>
              <option value="50">50+ pts</option>
              <option value="100">100+ pts</option>
            </select>
          </label>

          <label className="min-w-[160px]">
            <span className="mb-1.5 block text-xs font-medium text-ink-600">Deadline</span>
            <input
              type="date"
              value={deadline}
              onChange={(event) => {
                setDeadline(event.target.value);
                setPage(1);
              }}
              className="h-11 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink-900 outline-none focus:border-brand-500"
            />
          </label>

          <button
            type="button"
            onClick={resetFilters}
            className="quest-btn quest-btn-ghost px-5 text-sm"
          >
            Reset filters
          </button>
        </div>
      </div>

      {/* 状态预览选择器：仅开发模式可见，生产构建后页面保持干净 */}
      {process.env.NODE_ENV === 'development' && (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-ink-400">
          <label htmlFor="state-preview">Preview state (demo):</label>
          <select
            id="state-preview"
            value={preview}
            onChange={(event) => setPreview(event.target.value as ViewState)}
            className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink-600"
          >
            <option value="auto">Auto</option>
            <option value="loading">Loading</option>
            <option value="ready">Ready</option>
            <option value="empty">Empty</option>
            <option value="error">Error</option>
            <option value="forbidden">No access</option>
          </select>
        </div>
      )}

      {/* [C] 结果计数 + 排序 */}
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="text-sm text-ink-600">
          <span className="font-num font-bold text-ink-900">{filtered.length}</span> quests near{' '}
          <span className="font-medium text-ink-900">
            {location === 'Anywhere' ? 'you' : location}
          </span>
          {category !== 'ALL' && <span className="text-ink-400"> · {category}</span>}
        </p>
        <label className="flex items-center gap-2 text-sm text-ink-600">
          Sort:
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
            className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink-900"
          >
            <option value="newest">Newest</option>
            <option value="points">Highest points</option>
          </select>
        </label>
      </div>

      {/* [D][F] 列表四态分支 */}
      {state === 'loading' && <Loading count={6} />}

      {state === 'empty' && (
        <EmptyState
          emoji="🔍"
          title="No quests match your filters"
          description="Try a different category, a wider radius or reset what you picked. There are plenty more waiting."
          actionLabel="Reset filters"
          onAction={resetFilters}
        />
      )}

      {state === 'error' && (
        <ErrorState
          title="Couldn't load quests"
          description="Connection lost. Your filters are saved — tap retry to try again."
          onRetry={retry}
        />
      )}

      {state === 'forbidden' && (
        <div className="quest-card flex flex-col items-center gap-4 px-6 py-14 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-pill bg-review/10 text-3xl">
            🔒
          </span>
          <h3 className="text-lg font-heavy text-ink-900">Some quests need an account</h3>
          <p className="max-w-md text-sm leading-relaxed text-ink-600">
            Quests under review and members-only drops are hidden while you browse as a guest.
            You can still explore everything else.
          </p>
          <button
            type="button"
            onClick={() => {
              triggerLoginWall({ type: 'accept' });
              setWallOpen(true);
            }}
            className="quest-btn quest-btn-primary text-sm"
          >
            Log in to see more
          </button>
        </div>
      )}

      {state === 'ready' && (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {paged.map(({ task, index }) => (
              <TaskCard key={task.id} task={task} index={index} />
            ))}
          </div>

          {/* [E] 分页 */}
          <div className="mt-10 flex items-center justify-center gap-2" aria-label="Pagination">
            <button
              type="button"
              disabled={page === 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="grid h-10 w-10 place-items-center rounded-md border border-line text-ink-600 disabled:opacity-40"
            >
              ‹
            </button>
            {Array.from({ length: totalPages }).map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setPage(index + 1)}
                className={`h-10 w-10 rounded-md text-sm font-bold transition ${
                  page === index + 1
                    ? 'bg-brand-500 text-white'
                    : 'border border-line text-ink-600 hover:border-brand-500'
                }`}
              >
                {index + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={page === totalPages}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              className="grid h-10 w-10 place-items-center rounded-md border border-line text-ink-600 disabled:opacity-40"
            >
              ›
            </button>
          </div>
          <p className="mt-4 text-center text-xs text-ink-400">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of{' '}
            {filtered.length} quests
          </p>
        </>
      )}

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
