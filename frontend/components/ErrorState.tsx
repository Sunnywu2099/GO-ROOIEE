interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

/** 四态之一：错误态。文案给可操作下一步（对齐 02 §5.2），保留用户当前条件 */
export default function ErrorState({
  title = 'Something went wrong',
  description = 'Connection lost. Your progress is saved — tap retry to continue.',
  onRetry,
  retryLabel = 'Retry',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="quest-card flex flex-col items-center justify-center border-danger/20 px-6 py-14 text-center"
    >
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-pill bg-danger/10 text-3xl">
        ⚠️
      </div>
      <h3 className="text-lg font-heavy text-ink-900">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-600">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="quest-btn quest-btn-primary mt-6 text-sm"
        >
          ↻ {retryLabel}
        </button>
      )}
    </div>
  );
}
