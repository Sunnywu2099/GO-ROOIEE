/** 全局路由加载骨架：静态渲染，零 JS，避免白屏。 */
export default function Loading() {
  return (
    <div className="quest-container py-10" aria-busy="true" aria-label="Loading page">
      <div className="quest-skeleton mb-6 h-10 w-2/3 max-w-lg" />
      <div className="quest-skeleton mb-8 h-4 w-1/2 max-w-md" />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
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
    </div>
  );
}
