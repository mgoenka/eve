/* generated from app-platform/ui-kit — edit there and re-sync. */
// BackupModal's body. Loaded lazily by components/BackupModal.tsx the first time the modal opens.
import { useEffect, useRef, useState } from 'react';
import { useBackupStatus } from './BackupButton';
import { Modal } from './Modal';
import { ConfirmDialog } from './ConfirmDialog';
import { Switch } from './Switch';
import { LazyQRCode } from './LazyQRCode';
import { useToast } from './Toast';
import { CopyIcon, DownloadIcon, EyeIcon, KeyIcon, LinkIcon, RefreshIcon, UnlinkIcon, UploadIcon } from './icons';
import { copyToClipboard } from '../utils/share';
import { FetchError } from '../utils/fetchJson';
import { formatKey, normalizeKey, normalizeLinkCode } from '../utils/backupProtocol';
import type { Backup } from '../utils/backup';
import { backupLabel } from '../utils/backupLabel';

import { BackupMessageError } from './backupEntry';
import type { BackupModalProps } from './BackupModal';

const inputClass =
  'w-full p-3 bg-mg-surface border border-mg-border rounded-xl focus:outline-none focus:ring-2 focus:ring-mg-gold focus:border-mg-gold/50 placeholder-mg-muted text-mg-text';
const quietButton =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl text-sm font-semibold bg-mg-surface text-mg-muted border border-mg-border hover:text-mg-text hover:bg-mg-surface-2 hover:border-mg-border-strong transition-all disabled:opacity-40 disabled:cursor-not-allowed';
const goldButton =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl text-sm font-semibold bg-mg-surface text-mg-gold border border-mg-gold/25 hover:bg-mg-gold/12 hover:border-mg-gold/40 transition-all disabled:opacity-40 disabled:cursor-not-allowed';

/** Cloud backup (switch, link code + QR, recovery key) and file export / import, for a createBackup() engine. */
export function BackupModal({ open, onClose, backup, initialCode, title, what, noun, restoredMessage, files = true, linkNote, unlinkNote, unlinkConfirmMessage, unlinkedMessage, unlinkedNote }: BackupModalProps) {
  const s = useBackupStatus(backup);
  const { success, error } = useToast();
  const [link, setLink] = useState<{ code: string; expiresAt: number } | null>(null);
  const [making, setMaking] = useState(false);
  const [code, setCode] = useState(initialCode ?? '');
  const [joining, setJoining] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [restore, setRestore] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [busyFile, setBusyFile] = useState(false);
  const [askUnlink, setAskUnlink] = useState(false);
  /** Unlinked while this screen was open: say so where the button was (it doesn't offer the same thing again). */
  const [unlinked, setUnlinked] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // A second Enter before the first answer: a link code works once (the second try said "wrong code" after linking).
  const busy = useRef(false);

  useEffect(() => {
    if (initialCode) setCode(initialCode);
  }, [initialCode]);
  useEffect(() => {
    if (!open) {
      setShowKey(false);
      setRestore('');
      setUnlinked(false);
    }
  }, [open]);
  // The countdown ticks only while the screen is open (a closed modal re-rendered every second for 10 minutes).
  useEffect(() => {
    if (!link || !open) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [link, open]);
  const left = link ? Math.max(0, Math.round((link.expiresAt - now) / 1000)) : 0;
  useEffect(() => {
    if (link && left === 0) setLink(null);
  }, [link, left]);
  const linkedToast = useRef(() => {});
  linkedToast.current = () => success(`Linked! Your ${noun} now sync with the other device.`);
  // A code works once: when the other device used it, take it down here (it stayed until reload) and pull what that
  // device backs up. Asks every 5 s while the screen is open and visible; stops on a server without /link/status.
  useEffect(() => {
    if (!open || !link || typeof backup.linkCodeWaiting !== 'function') return;
    let stopped = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) { t = setTimeout(check, 5000); return; }
      const waiting = await backup.linkCodeWaiting(link.code);
      if (stopped) return;
      if (waiting === false && Date.now() < link.expiresAt - 1000) {
        setLink(null);
        linkedToast.current();
        backup.scheduleSync(4000);
        return;
      }
      if (waiting === null) return;
      t = setTimeout(check, 5000);
    };
    t = setTimeout(check, 5000);
    const onShow = () => { if (typeof document !== 'undefined' && !document.hidden) { clearTimeout(t); void check(); } };
    document.addEventListener('visibilitychange', onShow);
    return () => {
      stopped = true;
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [open, link, backup]);

  const make = async () => {
    setMaking(true);
    try {
      const l = await backup.createLinkCode();
      setNow(Date.now());
      setLink(l);
    } catch {
      error("Couldn't make a code. Check the connection and try again.");
    } finally {
      setMaking(false);
    }
  };

  const join = async () => {
    const c = normalizeLinkCode(code);
    if (!c) {
      error('Codes are 6 letters and numbers.');
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setJoining(true);
    try {
      const ok = await backup.redeemLinkCode(c);
      if (ok === null) error('That code is wrong or has expired. Make a new one on the other device.');
      else if (ok === false) error("Couldn't link right now. Try again.");
      else {
        success(`Linked! Your ${noun} now sync with the other device.`);
        setCode('');
        onClose();
      }
    } catch (e) {
      error(e instanceof BackupMessageError ? e.message : e instanceof FetchError && e.status === 429 ? 'Too many tries. Wait a bit and try again.' : "Couldn't link right now. Try again.");
    } finally {
      busy.current = false;
      setJoining(false);
    }
  };

  const doRestore = async () => {
    if (!normalizeKey(restore)) {
      error('A recovery key is 32 letters and numbers.');
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setRestoring(true);
    try {
      if (!(await backup.switchKey(restore))) {
        error('No backup has that key. Check it and try again.');
        return;
      }
      success(restoredMessage ?? `Restored. Your ${noun} are coming back.`);
      onClose();
    } catch (e) {
      error(e instanceof BackupMessageError ? e.message : "Couldn't reach the cloud. Check the connection and try again.");
    } finally {
      busy.current = false;
      setRestoring(false);
    }
  };

  // Unlink: this device keeps a copy of everything under a new key; the other devices keep the old one.
  const doUnlink = async () => {
    if (busy.current || typeof backup.unlink !== 'function') return;
    busy.current = true;
    // A code on screen hands out the key this device is leaving: take it down first (its "used?" check stops too).
    setLink(null);
    setShowKey(false);
    try {
      await backup.unlink();
      setAskUnlink(false);
      setUnlinked(true);
      success(unlinkedMessage ?? 'Unlinked. This device has its own backup now, with a new recovery key.');
    } catch (e) {
      error(e instanceof BackupMessageError ? e.message : "Couldn't unlink right now. Try again.");
    } finally {
      busy.current = false;
    }
  };

  const doExport = async () => {
    setBusyFile(true);
    try {
      await backup.downloadFile();
      success('Backup file saved.');
    } catch {
      error("Couldn't save the file.");
    } finally {
      setBusyFile(false);
    }
  };

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    setBusyFile(true);
    try {
      const r = await backup.importFile(file);
      if ('error' in r) error(r.error === 'other_app' ? "That backup file is from another app." : r.error === 'empty' ? 'That backup file is empty.' : "That isn't a backup file.");
      else {
        success(`Imported ${r.imported} ${r.imported === 1 ? 'item' : 'items'}.`);
        onClose();
      }
    } catch {
      error("Couldn't read that file.");
    } finally {
      setBusyFile(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const joinUrl = link ? `${location.origin}/?link=${link.code}` : '';
  // One backup for all of Mohit's apps (docs/backup-family.md).
  const family = backup.options.family !== false;
  const pretty = (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`;
  // Only a device whose backup has reached the cloud can be sharing it (a device that never synced has nothing to leave),
  // and not one whose key is its own (never linked, or just unlinked). Unknown (synced before that was recorded): shown.
  const canUnlink = typeof backup.unlink === 'function' && s.enabled && s.lastSyncAt > 0 && s.shared !== false;

  return (
    <Modal open={open} onClose={onClose} title={title ?? (s.cloud ? 'Backup and devices\u00a0☁️' : 'Backup 💾')} description={backupLabel(s)} size="md">
      <div className="flex flex-col gap-6">
        {s.cloud ? (
          <>
            <div className="flex flex-col gap-2">
              <Switch label="Back up to the cloud" description={`${what}, under a private key only your devices have`} checked={s.enabled} onChange={backup.setEnabled} />
              {family ? <p className="text-mg-2xs text-mg-muted">One backup for all of Mohit's apps: this switch, the key and link codes work for every one of them on this device.</p> : null}
              {s.enabled ? (
                <button type="button" className={`${quietButton} self-start`} onClick={() => void backup.syncNow()} disabled={s.state === 'syncing'}>
                  Sync now <RefreshIcon size={15} className={s.state === 'syncing' ? 'animate-spin' : ''} />
                </button>
              ) : null}
              {s.enabled && s.tooBig ? (
                <p className="text-mg-2xs text-mg-muted" role="status">
                  {s.tooBig === 1 ? '1 item is' : `${s.tooBig} items are`} too big to back up, so {s.tooBig === 1 ? 'it stays' : 'they stay'} on this device only.
                </p>
              ) : null}
            </div>

            <section className="flex flex-col gap-3" aria-label="Use on another device">
              <h3 className="text-sm font-semibold text-mg-text">New phone or another device 📱</h3>
              <p className="text-sm text-mg-muted">Make a code here, then enter it (or scan the QR) on the other device. Both then share the same {noun}{family ? ", and Mohit's other apps there join too" : ''}.</p>
              {link ? (
                <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-mg-surface border border-mg-gold/25">
                  <p className="font-mono text-3xl font-black tracking-[0.2em] text-mg-gold" aria-label={`Code ${link.code.split('').join(' ')}`}>{pretty(link.code)}</p>
                  <div className="rounded-xl bg-white p-2"><LazyQRCode value={joinUrl} size={168} label="QR code to link a device" /></div>
                  <p className="text-mg-2xs text-mg-muted">Works once, for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
                </div>
              ) : (
                <button type="button" className={`${goldButton} self-start`} onClick={make} disabled={making || !s.enabled}>
                  {making ? 'Making a code' : 'Get a link code'} <LinkIcon size={15} />
                </button>
              )}
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void join(); }}>
                <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="6-letter code" aria-label="Link code" maxLength={7} className={`${inputClass} font-mono tracking-widest uppercase placeholder:tracking-normal placeholder:normal-case placeholder:font-sans`} autoComplete="off" autoCapitalize="characters" autoFocus={!!initialCode} />
                <button type="submit" className={`${goldButton} shrink-0`} disabled={joining || !code.trim()}>
                  {joining ? 'Linking' : 'Link'} <LinkIcon size={15} />
                </button>
              </form>
              <p className="text-mg-2xs text-mg-muted">{linkNote ?? `Linking adds the ${noun} on this device to the other device's.`}</p>
              {canUnlink ? (
                <div className="flex flex-col gap-2 pt-1">
                  <button type="button" className={`${quietButton} self-start`} onClick={() => setAskUnlink(true)}>
                    Unlink this device <UnlinkIcon size={15} />
                  </button>
                  <p className="text-mg-2xs text-mg-muted">{unlinkNote ?? `Stops syncing with your other devices${family ? " in all of Mohit's apps" : ''}. This device keeps a copy of the ${noun} it has and gets its own new recovery key.`}</p>
                </div>
              ) : unlinked ? (
                <p className="text-mg-2xs text-mg-muted pt-1" role="status">{unlinkedNote ?? 'This device has its own backup now, with a new recovery key. Make a code above to link a device again.'}</p>
              ) : null}
            </section>

            <section className="flex flex-col gap-3" aria-label="Recovery key">
              <h3 className="text-sm font-semibold text-mg-text">Recovery key 🔑</h3>
              <p className="text-sm text-mg-muted">Save it in your notes or password manager. If you lose this phone, the key brings everything back{family ? " in all of Mohit's apps" : ''}.</p>
              {showKey ? (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-mg-surface border border-mg-border">
                  <code className="flex-1 min-w-0 break-all font-mono text-sm text-mg-text select-all">{formatKey(backup.getKey())}</code>
                  <button type="button" className={quietButton} onClick={() => void copyToClipboard(formatKey(backup.getKey()), 'Recovery key copied')}>Copy <CopyIcon size={15} /></button>
                </div>
              ) : (
                <button type="button" className={`${quietButton} self-start`} onClick={() => setShowKey(true)}>Show recovery key <EyeIcon size={15} /></button>
              )}
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void doRestore(); }}>
                <input value={restore} onChange={(e) => setRestore(e.target.value)} placeholder="Paste a recovery key" aria-label="Recovery key to restore" className={`${inputClass} font-mono text-sm`} autoComplete="off" spellCheck={false} />
                <button type="submit" className={`${quietButton} shrink-0`} disabled={restoring || !restore.trim()} aria-busy={restoring || undefined}>{restoring ? 'Restoring' : 'Restore'} <KeyIcon size={15} /></button>
              </form>
            </section>
          </>
        ) : null}

        {files ? (
          <section className="flex flex-col gap-3" aria-label="Backup file">
            <h3 className="text-sm font-semibold text-mg-text">Backup file 💾</h3>
            <p className="text-sm text-mg-muted">Save your {noun} to a file you keep, or bring a file back onto this device. No cloud needed.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={goldButton} onClick={() => void doExport()} disabled={busyFile}>Export to file <DownloadIcon size={15} /></button>
              <button type="button" className={quietButton} onClick={() => fileInput.current?.click()} disabled={busyFile}>Import from file <UploadIcon size={15} /></button>
              <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file to import" onChange={(e) => void doImport(e.target.files?.[0])} />
            </div>
          </section>
        ) : null}
      </div>
      <ConfirmDialog
        open={askUnlink}
        title="Unlink this device?"
        message={unlinkConfirmMessage ?? `Your other devices stop getting this device's changes, and this device stops getting theirs${family ? ", in all of Mohit's apps" : ''}. Nothing is deleted: this device keeps a copy of everything it has now, and the others keep theirs. You can link again any time with a new code.`}
        confirmLabel="Unlink"
        onConfirm={doUnlink}
        onCancel={() => setAskUnlink(false)}
      />
    </Modal>
  );
}

export default BackupModal;
