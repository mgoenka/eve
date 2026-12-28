/* generated from app-platform/ui-kit — edit there and re-sync. */
import { Suspense, useEffect } from 'react';
import type { ReactNode } from 'react';
import { useSettings } from '../hooks/useSettings';
import { haptic, hapticsSettingEnabled } from '../utils/haptics';
import { Modal } from './Modal';
import { Switch } from './Switch';
import { localAiSettingEnabled } from '../utils/localAiSetting';
import { lazyWithRetry } from '../utils/lazyWithRetry';

// The on-device AI row and its engine (utils/localAi.ts, ~22 KB) load only in apps with AI features: fetched when the
// browser is idle after the first screen, so the row is there when Settings opens (round 10).
const loadLocalAiSetting = () => import('./LocalAiSetting');
const LocalAiSetting = /* @__PURE__ */ lazyWithRetry(() => loadLocalAiSetting().then((m) => ({ default: m.LocalAiSetting })));

export interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  /** Default "Settings". */
  title?: ReactNode;
  /**
   * Hide toggles that don't apply (e.g. no sounds in the app). Shown by default; onDeviceAi only in apps with AI
   * features (true forces it); haptics only in apps that vibrate (true, or enableHapticsSetting() from utils/haptics:
   * a switch in an app that never vibrates did nothing). Opt-in (shown only with true): largeText ("Bigger text", for apps whose screens were
   * checked at 112.5%) and colorBlind ("Colour-blind friendly colours", for apps that take their player colours from
   * utils/playerColors.ts).
   */
  show?: { sound?: boolean; haptics?: boolean; reduceMotion?: boolean; onDeviceAi?: boolean; largeText?: boolean; colorBlind?: boolean };
  /** App-specific settings, rendered under the shared toggles. */
  children?: ReactNode;
  /** Small text at the bottom (e.g. version). */
  footnote?: ReactNode;
  /** The app's own sound state (e.g. its mute button): the "Sound effects" switch then shows and sets it. */
  sound?: { on: boolean; onChange: (on: boolean) => void };
}

/** Sound / haptics / reduce-motion toggles (persisted via useSettings) plus an app-specific slot. */
export function SettingsSheet({ open, onClose, title = 'Settings', show = {}, children, footnote, sound }: SettingsSheetProps) {
  const [s, set] = useSettings();
  const showAi = show.onDeviceAi === true || (show.onDeviceAi !== false && localAiSettingEnabled());
  useEffect(() => {
    if (!showAi) return;
    const idle = typeof requestIdleCallback === 'function' ? requestIdleCallback : (cb: () => void) => setTimeout(cb, 1500);
    // A warm-up only: a failed prefetch (offline, hidden tab) must never reload the page; the real open retries.
    idle(() => void loadLocalAiSetting().catch(() => {}));
  }, [showAi]);
  const vibrateSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="-mx-3 flex flex-col">
        {show.sound !== false ? (
          <Switch label="Sound effects" checked={sound ? sound.on : s.sound} onChange={(v) => (sound ? sound.onChange(v) : set({ sound: v }))} />
        ) : null}
        {show.haptics === true || (show.haptics !== false && hapticsSettingEnabled()) ? (
          <Switch
            label="Haptics"
            description={vibrateSupported ? 'Vibrate on taps and results' : 'Not supported on this device'}
            disabled={!vibrateSupported}
            checked={s.haptics && vibrateSupported}
            onChange={(v) => { set({ haptics: v }); if (v) haptic(15); }}
          />
        ) : null}
        {show.reduceMotion !== false ? (
          <Switch label="Reduce motion" description="Fewer animations and no confetti" checked={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })} />
        ) : null}
        {show.largeText === true ? (
          <Switch label="Bigger text" description="Larger words and buttons on this device" checked={s.largeText} onChange={(v) => set({ largeText: v })} />
        ) : null}
        {show.colorBlind === true ? (
          <Switch label="Colour-blind friendly colours" description="Player colours that stay apart for every kind of colour vision" checked={s.colorBlind} onChange={(v) => set({ colorBlind: v })} />
        ) : null}
        {/* Only in apps with AI features (AiCreditsHost / local AI helpers / enableLocalAiSetting), or show.onDeviceAi: true. */}
        {showAi ? (
          <Suspense fallback={null}>
            <LocalAiSetting />
          </Suspense>
        ) : null}
      </div>
      {children ? <div className="mt-4 border-t border-mg-border-subtle pt-4">{children}</div> : null}
      {footnote ? <p className="mt-4 text-center text-xs text-mg-subtle">{footnote}</p> : null}
    </Modal>
  );
}
