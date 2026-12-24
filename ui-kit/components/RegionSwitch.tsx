/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useCallback, useState } from 'react';
import { cx } from '../utils/cx';
import { REGION_OPTIONS, loadRegion, saveRegion, setActiveRegion, type Region } from '../utils/region';

/** This device's World / India pick for the game, remembered (see utils/region). */
export function useRegion(app: string): [Region, (r: Region) => void] {
  const [region, setRegionState] = useState<Region>(() => { const r = loadRegion(app); setActiveRegion(r); return r; });
  const setRegion = useCallback((r: Region) => {
    saveRegion(app, r);
    setActiveRegion(r);
    setRegionState(r);
  }, [app]);
  return [region, setRegion];
}

export interface RegionSwitchProps {
  value: Region;
  onChange: (r: Region) => void;
  disabled?: boolean;
  className?: string;
}

/** The home-page World 🌍 / India 🇮🇳 pill. Two 44px buttons in one rounded track, gold on the picked one. */
export function RegionSwitch({ value, onChange, disabled, className }: RegionSwitchProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Game content: World or India"
      className={cx('mx-auto inline-flex rounded-full border border-mg-border bg-mg-surface p-1', disabled && 'pointer-events-none opacity-50', className)}
    >
      {REGION_OPTIONS.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => { if (!on) onChange(o.id); }}
            className={cx(
              'min-h-11 min-w-[6.5rem] rounded-full px-4 text-sm font-semibold transition-colors',
              on ? 'bg-mg-gold text-mg-on-gold' : 'text-mg-muted hover:text-mg-gold',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
