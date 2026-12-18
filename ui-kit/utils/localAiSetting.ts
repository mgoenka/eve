/* generated from app-platform/ui-kit — edit there and re-sync. */
// Whether the app has AI features, so SettingsSheet shows the "Use this device's AI" switch (round 10: its own tiny
// module, so the settings sheet and the Sparks host know it without loading the local-AI engine, utils/localAi.ts).

let settingWanted = false;
/**
 * The app has AI features: SettingsSheet then shows the "Use this device's AI" switch. Called by AiCreditsHost
 * (every app with Sparks) and by the local-AI helpers when a feature uses them; call it yourself to show the switch
 * in an app with neither.
 */
export function enableLocalAiSetting(): void {
  settingWanted = true;
}
/** True once enableLocalAiSetting() ran (see there). */
export function localAiSettingEnabled(): boolean {
  return settingWanted;
}
