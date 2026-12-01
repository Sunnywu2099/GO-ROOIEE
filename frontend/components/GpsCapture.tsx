'use client';

import { useState } from 'react';
import type { GeoPoint } from '@/lib/types';
import {
  distanceMeters,
  GPS_RADIUS_METERS,
  type GpsProof,
} from '@/lib/submission';

interface GpsCaptureProps {
  value: GpsProof | null;
  onChange: (value: GpsProof | null) => void;
  /** 任务坐标；传入时展示「距目标 xxxx m」提示（仅提示，不硬拒，最终以服务端风险评分为准） */
  target?: GeoPoint;
  disabled?: boolean;
}

/**
 * P-05 [D] 定位区（对齐 02 §4.4 / §5.2）。
 * navigator.geolocation.getCurrentPosition → 坐标/精度；拒绝/超时 → 友好文案 + 手动输入占位。
 */
export default function GpsCapture({
  value,
  onChange,
  target,
  disabled = false,
}: GpsCaptureProps) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const locate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Location isn’t available in this browser. Enable it or enter coordinates below.');
      setManualOpen(true);
      return;
    }
    setLocating(true);
    setError(null);
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocating(false);
          setManualOpen(false);
          onChange({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            source: 'geolocation',
            capturedAt: new Date(position.timestamp).toISOString(),
          });
        },
        (positionError) => {
          setLocating(false);
          setManualOpen(true);
          switch (positionError.code) {
            case 1:
              setError('Location access is off. Enable it in your browser settings.');
              break;
            case 3:
              setError('Locating timed out. Try again or enter coordinates below.');
              break;
            default:
              setError('We couldn’t get your location. Try again or enter coordinates below.');
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    } catch {
      // 少数浏览器在权限策略下会同步抛错，统一降级为友好提示 + 手动占位
      setLocating(false);
      setManualOpen(true);
      setError('Location access failed. Enable it in your browser settings or enter coordinates below.');
    }
  };

  const applyManual = () => {
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (
      !latInput.trim() ||
      !lngInput.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      setManualError('Enter a valid latitude (-90~90) and longitude (-180~180).');
      return;
    }
    setManualError(null);
    setError(null);
    // TODO(W4): 手动坐标是无定位权限时的占位降级；上线前须由服务端与任务坐标/EXIF 交叉校验。
    onChange({ lat, lng, source: 'manual', capturedAt: new Date().toISOString() });
  };

  const distance =
    value && target ? distanceMeters(value, target) : null;
  const withinRadius = distance !== null && distance <= GPS_RADIUS_METERS;

  return (
    <section className="quest-card p-5" aria-labelledby="gps-title" aria-busy={locating}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="gps-title" className="text-lg font-bold text-ink-900">
          <span className="mr-2 text-brand-500">2.</span> Confirm your location
        </h2>
        {value && (
          <span className={`quest-chip ${withinRadius ? '' : '!bg-warning/10 !text-warning'}`}>
            {value.source === 'manual' ? 'Manual' : 'Located'}
          </span>
        )}
      </div>

      {value ? (
        <div className="space-y-3">
          <div className="rounded-md border border-line bg-surface-subtle p-4 font-num text-sm text-ink-900">
            <p>
              📍 {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
            </p>
            <p className="mt-1 text-xs text-ink-600">
              {typeof value.accuracy === 'number'
                ? `Accuracy ±${Math.round(value.accuracy)}m`
                : 'Accuracy unavailable (manual entry)'}
            </p>
          </div>

          {distance !== null && (
            <p
              className={`rounded-md px-3 py-2 text-sm font-medium ${
                withinRadius ? 'bg-success/10 text-success' : 'bg-warning/10 text-ink-600'
              }`}
            >
              {withinRadius
                ? `You're ${Math.round(distance)}m away ✓`
                : `${Math.round(distance)}m away — move within ${GPS_RADIUS_METERS}m to submit.`}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-ink-400">
            Distance feeds the risk score; the final decision follows verification.
          </p>

          {!disabled && (
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className="quest-btn quest-btn-ghost w-full text-sm disabled:opacity-50"
            >
              ↻ {locating ? 'Locating…' : 'Refresh location'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid min-h-[220px] place-items-center rounded-md border-2 border-dashed border-line bg-surface-subtle px-4 py-8 text-center">
          <div>
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-pill bg-accent-50 text-3xl">
              📍
            </div>
            <p className="text-sm font-bold text-ink-900">
              {locating ? 'Locating…' : 'No location yet'}
            </p>
            <p className="mx-auto mt-2 max-w-[260px] text-xs leading-relaxed text-ink-600">
              {locating
                ? 'Asking your browser for a precise position. This may take a few seconds.'
                : 'We need your position to confirm you are at the quest.'}
            </p>
            <button
              type="button"
              onClick={locate}
              disabled={disabled || locating}
              className="quest-btn quest-btn-primary mt-5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {locating ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Locating…
                </>
              ) : (
                '📍 Use my location'
              )}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 rounded-md bg-danger/10 px-3 py-2">
          <p className="text-xs font-medium text-danger">{error}</p>
          {!manualOpen && (
            <button
              type="button"
              onClick={locate}
              className="mt-2 text-xs font-bold text-brand-600 hover:underline"
            >
              ↻ Try again
            </button>
          )}
        </div>
      )}

      {manualOpen && !value && (
        <div className="mt-3 rounded-md border border-line p-3">
          <p className="mb-2 text-xs font-bold text-ink-900">Enter coordinates manually</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-ink-600">
              Latitude
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={latInput}
                onChange={(event) => setLatInput(event.target.value)}
                placeholder="37.7749"
                className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-2 font-num text-sm text-ink-900 outline-none focus:border-brand-500"
              />
            </label>
            <label className="text-xs text-ink-600">
              Longitude
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={lngInput}
                onChange={(event) => setLngInput(event.target.value)}
                placeholder="-122.4194"
                className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-2 font-num text-sm text-ink-900 outline-none focus:border-brand-500"
              />
            </label>
          </div>
          {manualError && (
            <p role="alert" className="mt-2 text-xs text-danger">{manualError}</p>
          )}
          <button
            type="button"
            onClick={applyManual}
            className="quest-btn quest-btn-ghost mt-3 w-full text-sm"
          >
            Use these coordinates
          </button>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-400">
            TODO: manual coordinates are a demo fallback — server-side cross-check with quest
            location and EXIF must be added before launch.
          </p>
        </div>
      )}
    </section>
  );
}
