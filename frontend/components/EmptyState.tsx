interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  emoji?: string;
}

/** 四态之一：空态。文案对齐 02 §5.2（给下一步动作，不显示错误码） */
export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  emoji = '🧭',
}: EmptyStateProps) {
  return (
    <div className="quest-card flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-pill bg-brand-50 text-3xl">
        {emoji}
      </div>
      <h3 className="text-lg font-heavy text-ink-900">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-600">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="quest-btn quest-btn-primary mt-6 text-sm"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
