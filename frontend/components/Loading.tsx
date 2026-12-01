interface LoadingProps {
  count?: number;
  variant?: 'card' | 'rows' | 'detail';
}

/** 四态之一：加载态。用 shimmer 骨架替代白屏（对齐 02 §2.1 各页加载态） */
export default function Loading({ count = 6, variant = 'card' }: LoadingProps) {
  if (variant === 'detail') {
    return (
      <div className="quest-container grid gap-8 py-8 lg:grid-cols-12" aria-busy="true" aria-label="Loading quest">
        <div className="space-y-4 lg:col-span-7">
          <div className="quest-skeleton aspect-video w-full" />
          <div className="quest-skeleton h-8 w-2/3" />
          <div className="quest-skeleton h-4 w-full" />
          <div className="quest-skeleton h-4 w-11/12" />
          <div className="quest-skeleton h-4 w-4/5" />
        </div>
        <div className="quest-skeleton h-56 w-full lg:col-span-5" />
      </div>
    );
  }

  if (variant === 'rows') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading rows">
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} className="quest-card flex items-center gap-4 p-4">
            <div className="quest-skeleton h-10 w-10 shrink-0 rounded-pill" />
            <div className="flex-1 space-y-2">
              <div className="quest-skeleton h-4 w-1/3" />
              <div className="quest-skeleton h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading quests"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="quest-card overflow-hidden">
          <div className="quest-skeleton aspect-[4/3] w-full rounded-none" />
          <div className="space-y-3 p-4">
            <div className="quest-skeleton h-5 w-4/5" />
            <div className="quest-skeleton h-3 w-1/2" />
            <div className="quest-skeleton h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
