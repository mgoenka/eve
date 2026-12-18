/* generated from app-platform/ui-kit — edit there and re-sync. */
// The parts of the backup modal an app needs before it opens: the error class an adapter throws and the hook that
// starts the engine and opens the modal for a ?link= URL. Apart from BackupModal.tsx, which loads lazily.
import { useEffect, useState } from 'react';
import { normalizeLinkCode } from '../utils/backupProtocol';
import type { Backup } from '../utils/backup';

/**
 * Throw this from an app's own backup adapter (switchKey / redeemLinkCode) when the person should read the reason
 * ("No business has this key", "Entries aren't in the cloud yet"); the modal shows its message as it is. Any other
 * error shows the modal's generic "couldn't reach the cloud" line, so technical text never reaches the toast.
 */
export class BackupMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupMessageError';
  }
}

/**
 * Starts the engine and opens the modal for a ?link=CODE URL (the QR's target), removing the parameter.
 *   const entry = useBackupEntry(backup);
 *   <AppHeader right={<BackupButton backup={backup} onClick={entry.show} pressed={entry.open} />} … />
 *   <BackupModal open={entry.open} onClose={entry.close} initialCode={entry.initialCode} backup={backup} … />
 */
export function useBackupEntry(backup: Backup) {
  const [open, setOpen] = useState(false);
  const [initialCode, setInitialCode] = useState<string | undefined>();
  useEffect(() => {
    backup.start();
    const url = new URL(location.href);
    if (!url.searchParams.has('link')) return;
    const c = normalizeLinkCode(url.searchParams.get('link') ?? '');
    url.searchParams.delete('link');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    if (c) {
      setInitialCode(c);
      setOpen(true);
    }
  }, [backup]);
  return { open, show: () => setOpen(true), close: () => setOpen(false), ...(initialCode ? { initialCode } : {}) };
}
