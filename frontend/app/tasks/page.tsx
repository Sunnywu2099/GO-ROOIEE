'use client';

import { useEffect, useMemo, useState } from 'react';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import Loading from '@/components/Loading';
import LoginWall from '@/components/LoginWall';
import TaskCard from '@/components/TaskCard';
import { taskApi } from '@/lib/api';
import { triggerLoginWall } from '@/lib/auth';
import { MOCK_TASKS, toDisplayTask } from '@/lib/types';

// W6：已接真实 GET /tasks（见下方 useEffect），MOCK_TASKS 仅作失败降级。
// Sprint1 演示分页用 4/页；生产固定 20（对齐 01 §1.2 / 02 P-02）。
const PAGE_SIZE = 4;

type ViewState = 'auto' | 'loading' | 'ready' | 'empty' | 'error' | 'forbidden';

/** P-02 任务广场：筛选 + 分页 + 四态分支（对齐 02 §4.2 / §5.2） */
export default function TasksPage() {
  const [location, setLocation] = useState('Anywhere');
  const [minPoints, setMinPoints] = useState('');
  const [deadline, setDeadline] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<ViewState>('auto');
  const [loading, setLoading] = useState(true);
  const [wallOpen, setWallOpen] = useState(false);
  // W6：真实 API 优先，失败降级 MOCK_TASKS（保留现有筛选 UI 与视觉）
  const [source, setSource] = useState(MOCK_TASKS);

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
        /* 保留 MOCK_TASKS 降级 */
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    let list = source.filter((task) => {
      if (minPoints && task.reward_points < Number(minPoints)) return false;
      if (deadline && new Date(task.deadline_at) > new Date(deadline)) return false;
      return true;
    });
    if (sort === 'points') {
      list = [...list].sort((a, b) => b.reward_points - a.reward_points);
    }
    return list;
  }, [minPoints, deadline, sort, source]);

  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => setLoading(false), 450);
    return () => window.clearTimeout(timer);
  }, [minPoints, deadline, sort, page]);

  // 四态：auto 由数据/加载状态推导；手动选项供测试与评审直接查看各态
  const state: Exclude<ViewState, 'auto'> =
    preview === 'auto'
      ? loading
        ? 'loading'
        : filtered.length > 0
          ? 'ready'
          : 'empty'
      : preview;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const resetFilters = () => {
    setLocation('Anywhere');
    setMinPoints('');
    setDeadline('');
    setSort('newest');
    setPage(1);
    setPreview('auto');
    setLoading(true);
    window.setTimeout(() => setLoading(false), 450);
  };

  const retry = () => {
    setPreview('auto');
    setLoading(true);
    window.setTimeout(() => setLoading(false), 450);
  };

  return (
    <div className="quest-container py-8">
      {/* [B] 筛选栏：sm 横向滚动，md+ 完整横排 */}
      <div className="quest-card mb-5 overflow-x-auto p-4">
        <div className="flex min-w-[560px] flex-wrap items-end gap-4 md:min-w-0">
          <label className="min-w-[160px] flex-1">
            <span className="mb-1.5 block text-xs font-medium text-ink-600">Location</span>
            <select
              value={location}
              onChange={(event) => setLocation(event.target.value)}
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

      {/* 状态预览选择器：TODO 接真实 API 后移除，仅供评审查看四态 */}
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

      {/* [C] 结果计数 + 排序 */}
      <div className="mb-5 flex items-center justify-between gap-4">
        <p className="text-sm text-ink-600">
          <span className="font-num font-bold text-ink-900">{filtered.length}</span> quests near{' '}
          <span className="font-medium text-ink-900">
            {location === 'Anywhere' ? 'you' : location}
          </span>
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
          description="No quests match your filters. Try a wider radius or reset what you picked."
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
            {paged.map((task) => (
              <TaskCard key={task.id} task={task} />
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
        </>
      )}

      <LoginWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
