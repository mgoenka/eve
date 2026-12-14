/* generated from app-platform/ui-kit — edit there and re-sync. */
import type { BackupStatus } from './backup';

/** One line for the backup state ("Backed up 5m ago", "Cloud backup is off"…). */
export function backupLabel(s: BackupStatus): string {
  if (!s.cloud) return 'Saved on this device';
  if (!s.enabled) return 'Cloud backup is off';
  if (s.state === 'syncing') return 'Syncing';
  if (s.state === 'offline') return 'Offline: saved on this device';
  if (s.state === 'error') return s.error ?? "Couldn't sync";
  if (!s.lastSyncAt) return 'Not synced yet';
  const sec = Math.round((Date.now() - s.lastSyncAt) / 1000);
  // Minutes rounded down (59m 40s said "60m ago"); older times in the person's own date format (it was always US).
  return `Backed up ${sec < 60 ? 'just now' : sec < 3600 ? `${Math.floor(sec / 60)}m ago` : new Date(s.lastSyncAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
}
