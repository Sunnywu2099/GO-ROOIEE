import Link from 'next/link';
import { getQuestContent } from '@/lib/content';
import type { MockTask } from '@/lib/types';

function dueLabel(iso: string): string {
  const days = Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
  );
  if (days === 0) return 'Due today';
  return `Due in ${days}d`;
}

/** P-02 任务卡：封面 4:3 + 品牌角标 + 积分 chip + 分类/难度/时长（对齐 02 §4.2 / §6.2 模板 A） */
export default function TaskCard({ task, index = 0 }: { task: MockTask; index?: number }) {
  const content = getQuestContent(task.id, index);

  return (
    <Link
      href={`/tasks/${task.id}`}
      className="quest-card quest-card-hover group block overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      aria-label={`View quest: ${task.title}`}
    >
      <div
        className={`relative aspect-[4/3] overflow-hidden bg-gradient-to-br ${task.coverTone}`}
      >
        <div className="absolute inset-0 grid place-items-center text-6xl transition-transform duration-300 group-hover:scale-110">
          {task.emoji}
        </div>
        <span className="absolute left-3 top-3 rounded-pill bg-white/85 px-2.5 py-1 text-[10px] font-heavy tracking-wide text-ink-900 backdrop-blur">
          (R) ROOIEE
        </span>
        <span className="quest-chip absolute right-3 top-3 border-0 bg-white/90 text-brand-600 shadow-sm">
          {task.reward_points} pts
        </span>
        <span className="absolute bottom-3 left-3 rounded-pill bg-rx-ink/85 px-2.5 py-1 text-[10px] font-bold tracking-widest text-white">
          {content.category}
        </span>
      </div>

      <div className="p-4">
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-ink-900 group-hover:text-brand-600">
          {task.emoji} {task.title}
        </h3>
        <p className="mt-1.5 line-clamp-1 text-xs text-ink-400">{task.location_name}</p>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-600">
          <span className="inline-flex items-center gap-1">📍 {task.distance_km} km</span>
          <span className="inline-flex items-center gap-1">⏱ {dueLabel(task.deadline_at)}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-ink-400">
          <span>{content.difficulty}</span>
          <span aria-hidden>·</span>
          <span>{content.duration}</span>
          <span aria-hidden>·</span>
          <span>LIVE PHOTO</span>
        </div>
      </div>
    </Link>
  );
}
