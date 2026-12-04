import Link from 'next/link';
import Image from 'next/image';
import { getQuestContent } from '@/lib/content';
import type { MockTask } from '@/lib/types';

const COVERS = [
  '/images/quest-city.jpg',
  '/images/quest-bike.jpg',
  '/images/quest-rooftop.jpg',
  '/images/quest-street.jpg',
];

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
      <div className="relative aspect-[4/3] overflow-hidden bg-[var(--ed-paper)]">
        <Image
          src={COVERS[index % COVERS.length]}
          alt=""
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span className="absolute inset-0 bg-gradient-to-t from-[rgba(23,22,20,.5)] to-transparent" aria-hidden />
        <span className="ed-tag absolute left-3 top-3 z-10 !border-[var(--ed-paper-hi)] !bg-[var(--ed-paper-hi)] !text-[9px]">
          (R) ROOIEE
        </span>
        <span className="ed-tag ed-tag-acid absolute right-3 top-3 z-10 !text-[9px]">
          +{task.reward_points} XP
        </span>
        <span className="ed-tag absolute bottom-3 left-3 z-10 !border-[var(--ed-paper-hi)] !text-[var(--ed-paper-hi)] !text-[9px]">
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
