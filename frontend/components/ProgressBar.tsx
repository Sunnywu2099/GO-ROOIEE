interface ProgressBarProps {
  current: number;
  target: number;
  label?: string;
}

/** 积分进度条：橙→青绿渐变（--progress-fill），右侧显示 当前/目标（对齐 02 §3.6） */
export default function ProgressBar({ current, target, label }: ProgressBarProps) {
  const percent =
    target > 0 ? Math.min(100, Math.max(0, Math.round((current / target) * 100))) : 0;
  const remaining = Math.max(0, target - current);

  return (
    <div className="w-full">
      {(label || target > 0) && (
        <div className="mb-2 flex items-end justify-between gap-3">
          <span className="text-sm font-medium text-ink-600">
            {label ?? `${remaining} more points → free box`}
          </span>
          <span className="font-num text-sm font-bold text-ink-900">
            {current}/{target} pts
          </span>
        </div>
      )}
      <div
        className="h-2.5 w-full overflow-hidden rounded-pill bg-line"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={current}
      >
        <div
          className="h-full rounded-pill bg-progress-fill transition-[width] duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
