/* generated from app-platform/ui-kit — edit there and re-sync. */
import { Suspense, useState } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import type { Backup } from '../utils/backup';

export { BackupButton, useBackupStatus } from './BackupButton';
export { BackupMessageError, useBackupEntry } from './backupEntry';

export interface BackupModalProps {
  open: boolean;
  onClose: () => void;
  backup: Backup;
  /** A link code from a ?link= URL (useBackupEntry gives it). */
  initialCode?: string;
  /** Default "Backup and devices ☁️" ("Backup 💾" for file-only apps). */
  title?: string;
  /** What gets backed up, for the switch: "Friends, games and history". */
  what: string;
  /** Plural noun for the data in sentences: "scores", "wheels", "saved boards". */
  noun: string;
  /** Toast after a restore. Default "Restored. Your {noun} are coming back." */
  restoredMessage?: string;
  /** Export / import a JSON file. Default true. */
  files?: boolean;
  /** Line under the link form. Default "Linking adds the {noun} on this device to the other device's." */
  linkNote?: string;
  /** Line under "Unlink this device". Default: it stops syncing, and this device keeps a copy under a new key. */
  unlinkNote?: string;
  /** The "Unlink this device?" confirm text. Default: what stops syncing and that nothing is deleted. */
  unlinkConfirmMessage?: string;
  /** Toast after unlinking. Default "Unlinked. This device has its own backup now, with a new recovery key." */
  unlinkedMessage?: string;
  /** Line shown where the Unlink button was, right after unlinking. Default: own backup now, link again with a code. */
  unlinkedNote?: string;
}

const BackupModalImpl = /* @__PURE__ */ lazyWithRetry(() => import('./BackupModalImpl'));

/**
 * Cloud backup (switch, link code + QR, recovery key) and file export / import, for a createBackup() engine.
 * The modal's body is its own chunk (BackupModalImpl.tsx), loaded the first time it opens; after that it stays
 * mounted and keeps its state, as before.
 */
export function BackupModal(props: BackupModalProps) {
  const [used, setUsed] = useState(props.open);
  if (props.open && !used) setUsed(true);
  if (!used) return null;
  return (
    <Suspense fallback={null}>
      <BackupModalImpl {...props} />
    </Suspense>
  );
}

export default BackupModal;
