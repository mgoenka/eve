/* generated from app-platform/ui-kit — edit there and re-sync. */
import { getSettings } from './settingsStore';

let hapticsSetting = false;
/**
 * This app vibrates (it calls haptic() / haptics.*): show the "Haptics" switch in the kit SettingsSheet. Call it once,
 * at module level next to the app's imports (or pass the sheet show={{ haptics: true }}). Apps that never vibrate leave
 * it out, so their settings don't offer a switch that does nothing.
 */
export function enableHapticsSetting(): void {
  hapticsSetting = true;
}
/** True once enableHapticsSetting() ran. */
export const hapticsSettingEnabled = (): boolean => hapticsSetting;

/** Vibrate if supported, the user has haptics on and has tapped the page once. Never throws. */
export function haptic(pattern: number | number[] = 10): boolean {
  try {
    if (!getSettings().haptics) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    // Before the first tap Chrome refuses (and logs an error): an AI's roll or the turn buzz on a phone nobody touched.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return false;
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/** Named presets so every app feels the same. */
export const haptics = {
  tap: () => haptic(10),
  select: () => haptic(15),
  success: () => haptic([20, 40, 20]),
  warning: () => haptic([30, 60, 30]),
  error: () => haptic([60, 40, 60]),
  buzz: () => haptic(120),
};
