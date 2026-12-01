'use client';

import { useEffect, useState } from 'react';
import {
  hasConsentDecision,
  reportUtm,
  setConsent,
  track,
} from '@/lib/analytics';

/**
 * 固定底部的克制同意条（暖色品牌风、小尺寸）。
 * - SSR 首帧不渲染，挂载后读 localStorage 决定显隐，避免 hydration 不一致。
 * - 同意：setConsent(true) → 补发 reportUtm() + track('landing_view')。
 * - 拒绝（仅必要）：只存 false，不发任何埋点请求。
 * - 做过选择后不再出现（状态持久化）。
 */
export default function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(!hasConsentDecision());
  }, []);

  if (!visible) return null;

  const accept = () => {
    setConsent(true);
    setVisible(false);
    reportUtm();
    track('landing_view');
  };

  const reject = () => {
    setConsent(false);
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center px-4 pb-4"
    >
      <div className="pointer-events-auto flex w-full max-w-2xl flex-wrap items-center gap-3 rounded-2xl border-2 border-rx-ink bg-rx-paper px-4 py-3 shadow-[6px_6px_0_#191C23]">
        <p className="min-w-[200px] flex-1 text-xs leading-relaxed text-rx-ink/75">
          We use a tiny cookie to understand how the playground is discovered. Your call.
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={reject}
            className="rounded-full border-2 border-rx-ink/25 bg-transparent px-4 py-2 text-xs font-bold text-rx-ink/70 transition hover:border-rx-ink"
          >
            仅必要
          </button>
          <button
            type="button"
            onClick={accept}
            className="rounded-full border-2 border-rx-ink bg-rx-lime px-4 py-2 text-xs font-bold text-rx-ink transition hover:-translate-y-0.5"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
