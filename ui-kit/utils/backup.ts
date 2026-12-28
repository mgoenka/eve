/* generated from app-platform/ui-kit — edit there and re-sync. */
import { FetchError, fetchJson } from './fetchJson';
import { RESET_SAVED_DATA_EVENT, keepUnreadable, matchesKeyPattern, safeGet, safeRemove, safeSet, takeUnreadable, type ResetSavedDataDetail } from './storage';
import { showToast } from './toastBus';
import { KEY_ALPHABET, KEY_LENGTH, LIMITS, cleanFamilyRecord, cleanRecord, mergeFamily, normalizeKey, normalizeLinkCode, parseBackupFile, planFamily, randomCode, type BackupFile, type FamilyRecord, type SyncRecord, type SyncResponse } from './backupProtocol';
import { nativeShell } from './nativeShell';

/**
 * Local-first backup and sync (the engine behind BackupModal; Scorer's model, for any app).
 *
 * Everything lives on the device first. Records ({id, kind, updatedAt, data}) are pushed to the app's server
 * (server-kit/backup) under a private 32-character key, 0.6 s after each change, and pulled when the app opens, when
 * it comes back to the foreground and when the network returns. No timed polling by default (Mohit, 2026-12-02: sync
 * on app open only); `pullEveryMs` / `liveEveryMs` opt in to a regular pull or a live /changed check. The newest change (updatedAt)
 * wins per record. A short one-use link code (or its QR) pairs another device; the recovery key restores a lost one.
 * "Export to file" / "Import from file" work without the cloud. Several tabs of the app on one device share the
 * records: each takes the others' changes (storage events, and before every save) and the backup switch.
 *
 * Two ways to use it:
 *   - records you own: `backup.put(kind, id, data)`, `backup.remove(id)`, `backup.live(kind)` (Scorer);
 *     writes nobody asked for right now (save on unmount, a timer, an autosave) use `backup.putIfLive(kind, id, data)`:
 *     it does nothing for a record deleted here or on another device (pulled tombstone), so it can't bring it back;
 *   - existing localStorage keys, unchanged app code: `backupKeys(backup, { keys: [...] })` (see below).
 *
 * `encrypt: true` encrypts every record (AES-GCM, key from HKDF of the recovery key) before it leaves the device;
 * the server then only ever stores ciphertext, under a token derived from the key. The key itself reaches the
 * server only while a link code is waiting (10 minutes, one use).
 */

export type BackupSyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'off';

export interface BackupStatus {
  state: BackupSyncState;
  lastSyncAt: number;
  enabled: boolean;
  /** Changes not in the cloud yet. */
  pending: number;
  /** Live records on this device. */
  count: number;
  error?: string;
  /** False when this app backs up to files only. */
  cloud: boolean;
  /** Changes too big (or not valid) to back up: they stay on this device only. Left out when 0. */
  tooBig?: number;
  /**
   * Whether this device's key is (or may be) shared with another device: true after a link (either side) or a
   * restore, false for a key only this device has (never linked, or just unlinked), null when it can't be known (a
   * device that synced before this was recorded and never moved its key: it may have made a link code). Optional:
   * a hand-made Backup may leave it out (BackupModal then shows Unlink as before).
   */
  shared?: boolean | null;
}

export type ApplyReason = 'sync' | 'restore';

export interface BackupOptions {
  /** App id (lowercase, as on the server): 'spinner'. */
  app: string;
  /** Server base, default '/api/backup' (routes: /sync, /link/create, /link/redeem). */
  endpoint?: string;
  /** Default 'x-mg-backup-key'. */
  keyHeader?: string;
  /** localStorage keys. Default `${app}:backup:db:v1`, `${app}:backup:key:v1`, `${app}:backup:prefs:v1`. */
  storageKeys?: { db: string; key: string; prefs: string };
  /** Record kinds the app uses (others from the network are dropped). */
  kinds?: readonly string[];
  /** Cloud backup on until the user turns it off. Default true. */
  defaultEnabled?: boolean;
  /** false: export / import files only, never the network. Default true. */
  cloud?: boolean;
  encrypt?: boolean;
  /**
   * Regular pull while the page is visible. Default 0: off (Mohit, 2026-12-02: sync on app open, on coming back to the
   * foreground and when the network returns, no polling). With live sync on, it only runs if no sync for 5 minutes.
   */
  pullEveryMs?: number;
  /** First wait before a failed sync with changes waiting tries again (doubles, up to 30 s). Default 15 s. */
  retryAfterFailMs?: number;
  /**
   * Live sync (docs/backup-family.md): while the page is visible and online, ask the server every `liveEveryMs`
   * whether anything changed in this key's space (a tiny GET), and sync at once when it did, so linked devices see
   * each other's changes within a few seconds. Default 0: off (no polling, see pullEveryMs). `liveCheck()` still
   * works when called.
   */
  liveEveryMs?: number;
  /** Least time between two change-triggered syncs (default 4000): saves made in steps go up together. Tests shorten it. */
  syncGapMs?: number;
  /**
   * Stay off the network until there is something to back up (or the user linked / restored a key), so visitors who
   * never make anything cost nothing. Default true.
   */
  lazy?: boolean;
  /**
   * How switching to another key (link code or recovery key) treats this device's data.
   * 'adopt' (default): the backup's copy of every record wins; records only on this device are added to it.
   * 'merge': plain last-writer-wins by updatedAt (Scorer).
   */
  switchMode?: 'adopt' | 'merge';
  /** Keep only {id, kind, updatedAt} on the device and read the data through `dataOf` when pushing (backupKeys). */
  metaOnly?: boolean;
  dataOf?: (rec: SyncRecord) => unknown;
  /** Toast when the device storage is full. */
  storageFullMessage?: string;
  /**
   * One backup for every app (docs/backup-family.md): share the private key and the backup switch with Mohit's other
   * apps in this browser (a cookie on .mohitgoenka.com) or on this Android device (the app shell). Default true.
   */
  family?: boolean;
  /** Where the family record is read / written. Default: the Android shell's bridge, else `${endpoint}/family`. */
  familyTransport?: FamilyTransport;
  /**
   * Upgrade a record that came from the cloud or a file before it is stored: another device may run an older (or
   * newer) version of the app whose data has another shape. Return the record to keep (changed or not), or null to
   * leave it out. A throw counts as null. (backupKeys apps: use BackupKeySpec.migrate instead.)
   */
  migrate?: (rec: SyncRecord) => SyncRecord | null;
  /**
   * With lazy: records alone don't open a cloud space (or publish a family key) until the person has tapped or pressed
   * a key in this app once on this device (remembered), so the keys an app writes by itself on a first visit, its
   * defaults, cost nothing (round 10, Mohit OK 2026-12-19). A linked / restored / adopted key syncs as before.
   * Default: on for createKeyBackup, off for createBackup (its records come from explicit put()). Browsers only.
   */
  waitForTouch?: boolean;
}

/** Reads every family record this app can see, and stores this app's own. */
export interface FamilyTransport {
  read(): Promise<FamilyRecord[]>;
  write(r: FamilyRecord): Promise<void>;
  /** true: every app keeps its own record (Android), so write it whenever it changes, not only to correct others. */
  perApp?: boolean;
}

/** The Android shell's bridge when it has one, else the app server's cookie route. */
export function defaultFamilyTransport(endpoint = '/api/backup'): FamilyTransport {
  const bridge = (nativeShell() as { backupFamily?: { get?: () => Promise<string>; set?: (json: string) => void } } | null)?.backupFamily;
  if (bridge && typeof bridge.get === 'function' && typeof bridge.set === 'function') {
    return {
      perApp: true,
      async read() {
        const raw = await Promise.race([bridge.get!(), new Promise<string>((r) => setTimeout(() => r('[]'), 4000))]);
        const list = JSON.parse(String(raw || '[]')) as unknown;
        return (Array.isArray(list) ? list : []).map(cleanFamilyRecord).filter((r): r is FamilyRecord => !!r);
      },
      async write(r) {
        bridge.set!(JSON.stringify(r));
      },
    };
  }
  return {
    async read() {
      // mg_bk_on=1 says a record exists (the record itself is httpOnly): no cookie, no request.
      if (typeof document === 'undefined' || !/(?:^|;\s*)mg_bk_on=1(?:;|$)/.test(String(document.cookie ?? ''))) return [];
      const r = cleanFamilyRecord(await fetchJson<unknown>(`${endpoint}/family`, { timeoutMs: 6000 }));
      return r ? [r] : [];
    },
    async write(r) {
      await fetchJson(`${endpoint}/family`, { method: 'POST', body: { record: r }, timeoutMs: 8000 });
    },
  };
}

export interface Backup {
  readonly app: string;
  readonly options: Readonly<BackupOptions>;
  status(): BackupStatus;
  subscribe(fn: () => void): () => void;
  /** Called with records that came from the cloud / a file / a restore, after they are stored. */
  onApplied(fn: (records: SyncRecord[], reason: ApplyReason) => void): () => void;
  /** Called before every push / export so callers can record pending changes (backupKeys scans its keys). */
  beforeSync(fn: () => void): () => void;

  get(id: string): SyncRecord | undefined;
  all(): SyncRecord[];
  live<T = unknown>(kind: string): T[];
  /** Store a record (an explicit user save: it wins over a deletion made elsewhere, as the newer write). */
  put(kind: string, id: string, data: unknown): void;
  /**
   * Like put(), but a no-op (false) when the record is deleted, here or on another device: for background writes
   * (unmount / timer / autosave) that must never bring back a record someone deleted. New ids are stored as usual.
   */
  putIfLive(kind: string, id: string, data: unknown): boolean;
  remove(id: string): void;
  newId(prefix: string): string;

  getKey(): string;
  switchKey(raw: string): Promise<boolean>;
  syncNow(): Promise<void>;
  scheduleSync(delay?: number): void;
  /** One live-sync check now (start() runs one every `liveEveryMs` while visible): syncs if the space changed. */
  liveCheck(): Promise<void>;
  setEnabled(on: boolean): void;
  createLinkCode(): Promise<{ code: string; expiresAt: number }>;
  /** true linked, null wrong / expired code. Throws on network trouble. */
  redeemLinkCode(code: string): Promise<boolean | null>;
  /**
   * For the device showing a code it made: true still waiting, false used (or expired), null unknown (offline, or a
   * server from before /link/status). BackupModal takes the code down once the other device used it.
   */
  linkCodeWaiting(code: string): Promise<boolean | null>;
  /**
   * Stop sharing with the other devices: this device moves to a new private key with a copy of everything it has
   * (the old key stays with the other devices). Optional for app adapters (BackupModal hides Unlink without it).
   */
  unlink?(): Promise<void>;
  /** Check the other apps' shared backup now (start() does it, and again when the app comes back). */
  syncFamily(): Promise<void>;
  /** Start syncing (idempotent). */
  start(): void;

  exportFile(): Promise<BackupFile>;
  downloadFile(): Promise<void>;
  /**
   * Account deletion: delete this key's cloud backup (every record) and forget the backup on this device
   * (records, key, settings). The app clears its own data. Works offline for the device part; throws if the cloud
   * delete fails.
   */
  eraseCloud(): Promise<void>;
  /** Forget the backup on this device only (the cloud copy stays under the recovery key). */
  forgetDevice(): void;
  /**
   * Forget these records on this device without deleting them anywhere (no tombstones): the next pull brings them
   * back from the cloud. ErrorBoundary's "Erase and reload" uses it (through backupKeys) for the keys it erases.
   */
  dropLocal(ids: string[]): void;
  /** Called with ErrorBoundary's erase patterns (undefined: everything) before it erases; then the backup stops. */
  onReset(fn: (keys: string[] | undefined) => void): () => void;
  /** Records in the file are added to this device (the file's copy wins) and then backed up. */
  importFile(file: Blob): Promise<{ imported: number } | { error: 'not_backup' | 'other_app' | 'empty' }>;
}

interface Persisted {
  records: Record<string, SyncRecord>;
  dirty: string[];
  cursor: number;
  /**
   * When this device's backup last started over (forgetDevice; ms, 0 = never): another tab's copy from before that
   * is stale and must not bring the forgotten records back; a copy from after it means this tab must start over too.
   */
  gen?: number;
  /**
   * Which key the "not backed up yet" marks are about (a hash of it; missing in copies from older app versions).
   * After Unlink or a link in one tab, the other tabs' "backed up" marks are about the old key's space.
   */
  k?: string;
}

const enc = new TextEncoder();
/** Least time between two scheduled syncs (see scheduleSync): an action that saves in steps goes up as one push. */
const SYNC_GAP_MS = 4000;
const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hkdf(secret: string, info: string, usage: 'aes' | 'bits'): Promise<CryptoKey | Uint8Array> {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey', 'deriveBits']);
  const params = { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('mg-backup-v1'), info: enc.encode(info) };
  if (usage === 'bits') return new Uint8Array(await crypto.subtle.deriveBits(params, base, 256));
  return crypto.subtle.deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Server token for an encrypted space: 32 alphabet characters derived from the key (not the key itself). */
export async function authTokenFor(app: string, key: string): Promise<string> {
  const bits = (await hkdf(key, `${app}:auth`, 'bits')) as Uint8Array;
  // 32 bytes → 32 characters; the token only has to be unguessable (256 derived bits), not uniform.
  return Array.from(bits.subarray(0, KEY_LENGTH), (b) => KEY_ALPHABET[b % KEY_ALPHABET.length]).join('');
}

const SYNC_RETRY_CAP_MS = 30_000;
/** The wait before a failed sync tries again: `base`, doubling per failure in a row, never past 30 s (or `base` if an
 *  app chose a longer first wait). Exported for tests. */
export function syncRetryWaitMs(base: number, streak: number): number {
  const cap = Math.max(SYNC_RETRY_CAP_MS, base);
  return Math.min(cap, base * 2 ** Math.min(Math.max(0, streak), 4));
}

export function createBackup(opts: BackupOptions): Backup {
  const app = opts.app;
  const endpoint = opts.endpoint ?? '/api/backup';
  const keyHeader = opts.keyHeader ?? 'x-mg-backup-key';
  const keys = opts.storageKeys ?? { db: `${app}:backup:db:v1`, key: `${app}:backup:key:v1`, prefs: `${app}:backup:prefs:v1` };
  const cloud = opts.cloud !== false;
  const lazy = opts.lazy !== false;
  const pullEveryMs = opts.pullEveryMs ?? 0;
  const retryAfterFailMs = Math.max(1, opts.retryAfterFailMs ?? 15_000);
  const liveEveryMs = opts.liveEveryMs ?? 0;
  const syncGapMs = Math.max(0, opts.syncGapMs ?? SYNC_GAP_MS);
  /** With live sync working, the regular pull is only a safety net. */
  const SAFETY_PULL_MS = 5 * 60_000;
  const switchMode = opts.switchMode ?? 'adopt';
  const hasWindow = typeof window !== 'undefined';
  // waitForTouch: no PointerEvent (node tests, very old WebViews) means no gate.
  const touchKey = `${app}:backup:touched:v1`;
  let touched = !(lazy && opts.waitForTouch && hasWindow && typeof (window as { PointerEvent?: unknown }).PointerEvent !== 'undefined')
    || safeGet(touchKey) === '1';
  const TOUCH_EVENTS = ['pointerdown', 'keydown'] as const;
  const onFirstTouch = () => {
    for (const t of TOUCH_EVENTS) window.removeEventListener(t, onFirstTouch, true);
    if (touched) return;
    touched = true;
    safeSet(touchKey, '1');
    if (dirty.size > 0 || liveCount() > 0) scheduleSync();
  };
  if (!touched) for (const t of TOUCH_EVENTS) window.addEventListener(t, onFirstTouch, { capture: true, passive: true });

  /** The stored text this tab last read or wrote (db / prefs): anything else there was written by another tab. */
  let lastDbText: string | null = null;
  let lastPrefsText: string | null = null;
  const parseDb = (raw: string | null): Persisted | null => {
    try {
      if (raw) {
        const p = JSON.parse(raw) as Persisted;
        if (p && p.records && typeof p.records === 'object' && !Array.isArray(p.records) && Array.isArray(p.dirty) && typeof p.cursor === 'number') {
          return { records: p.records, dirty: p.dirty, cursor: p.cursor, gen: Number.isFinite(p.gen) ? Number(p.gen) : 0, ...(typeof p.k === 'string' ? { k: p.k } : {}) };
        }
      }
    } catch {
      /* corrupt */
    }
    return null;
  };
  const load = (): Persisted => {
    const raw = safeGet(keys.db);
    lastDbText = raw;
    const db = parseDb(raw);
    // Round 13: a half-written or hand-edited store starts empty (the cloud copy pulls back in from cursor 0) but the
    // bad text is kept aside under `<db key>:unreadable` first, never silently written over.
    if (!db && raw) keepUnreadable(keys.db, raw);
    return db ?? { records: {}, dirty: [], cursor: 0, gen: 0 };
  };

  // shared: see BackupStatus.shared (null = unknown). It belongs to the key: a newer `at` (key move) brings its own.
  type Prefs = { enabled: boolean; lastSyncAt: number; used: boolean; at: number; onAt: number; solo: boolean; shared: boolean | null };
  /** Before `shared` was recorded: a moved key (link, restore, family) may be shared; one never synced is not. */
  const guessShared = (p: Partial<Prefs>): boolean | null => ((p.at ?? 0) > 0 ? true : p.lastSyncAt || p.used ? null : false);
  const parsePrefs = (raw: string | null): Prefs => {
    try {
      const p = JSON.parse(raw || '{}') as Partial<Prefs>;
      const shared = typeof p.shared === 'boolean' ? p.shared : guessShared(p);
      return { enabled: cloud && (p.enabled ?? opts.defaultEnabled ?? true), lastSyncAt: p.lastSyncAt ?? 0, used: !!p.used, at: p.at ?? 0, onAt: p.onAt ?? 0, solo: !!p.solo, shared };
    } catch {
      if (raw) keepUnreadable(keys.prefs, raw);
      return { enabled: cloud && (opts.defaultEnabled ?? true), lastSyncAt: 0, used: false, at: 0, onAt: 0, solo: false, shared: false };
    }
  };
  const prefs: Prefs = parsePrefs((lastPrefsText = safeGet(keys.prefs)));
  /**
   * Another tab's settings (it keeps its own copy in memory): its newer switch (onAt) and key change (at) win, so this
   * tab never turns the backup back on with its next save. True when the switch changed here.
   */
  const mergePrefs = (raw: string): boolean => {
    const o = parsePrefs(raw);
    let flipped = false;
    if (o.onAt > prefs.onAt) {
      prefs.onAt = o.onAt;
      flipped = prefs.enabled !== o.enabled;
      prefs.enabled = o.enabled;
    }
    if (o.at > prefs.at) {
      prefs.at = o.at;
      prefs.solo = o.solo;
      prefs.shared = o.shared;
    } else if (o.at === prefs.at && o.shared === true) {
      prefs.shared = true; // the other tab made a link code for this same key
    }
    prefs.used ||= o.used;
    prefs.lastSyncAt = Math.max(prefs.lastSyncAt, o.lastSyncAt);
    return flipped;
  };
  const switchFlipped = () => {
    state = prefs.enabled ? (state === 'off' ? 'idle' : state) : 'off';
    emit();
    if (prefs.enabled) scheduleSync(300);
  };
  const savePrefs = () => {
    const cur = safeGet(keys.prefs);
    const flipped = cur !== null && cur !== lastPrefsText && mergePrefs(cur);
    const text = JSON.stringify(prefs);
    if (safeSet(keys.prefs, text)) lastPrefsText = text;
    if (flipped) switchFlipped();
  };

  let db = load();
  const dirty = new Set(db.dirty);
  let state: BackupSyncState = prefs.enabled ? 'idle' : 'off';
  let lastError: string | undefined;
  let status: BackupStatus | null = null;
  const listeners = new Set<() => void>();
  const appliedListeners = new Set<(r: SyncRecord[], why: ApplyReason) => void>();
  const beforeListeners = new Set<() => void>();

  // ---------- other tabs ----------
  // Every tab of the app keeps its own copy of the records in memory but they share one stored copy: without this, the
  // tab that saved last wrote its old copy over the other's new records (Scorer: a game played in one tab vanished
  // when a tab left open on another screen saved; offline or with the backup off, it was gone for good).
  /** The key db.cursor belongs to (another tab may link / restore another key: then pull that one from the start). */
  let cursorKey: string | null = normalizeKey(safeGet(keys.key) ?? '');
  const keyTag = (k: string | null | undefined) => (k ? hashString(k) : '');
  /**
   * Another tab forgot the backup on this device (account deletion / "forget") at `gen`: this tab drops its records
   * too, except changes made here after that moment (`keepAfter`) and not backed up yet (0: the moment is unknown).
   */
  function startedOverElsewhere(gen: number, keepAfter = gen) {
    epoch++;
    clearTimeout(saveTimer);
    saveTimer = undefined;
    clearTimeout(syncTimer);
    const keep = keepAfter > 0 ? Object.values(db.records).filter((r) => dirty.has(r.id) && r.updatedAt > keepAfter) : [];
    db = { records: Object.fromEntries(keep.map((r) => [r.id, r])), dirty: [], cursor: 0, gen };
    dirty.clear();
    for (const r of keep) dirty.add(r.id);
    cursorKey = normalizeKey(safeGet(keys.key) ?? '');
    Object.assign(prefs, parsePrefs((lastPrefsText = safeGet(keys.prefs))));
    state = prefs.enabled ? 'idle' : 'off';
    lastError = undefined;
  }
  /**
   * Takes another tab's stored copy into this tab's: the newer copy of each record (updatedAt, as a sync does) with
   * that tab's "not backed up yet" marks. `ahead`: this tab holds something the stored copy lacks (write it back).
   */
  function absorb(raw: string | null): { got: SyncRecord[]; ahead: boolean } {
    const got: SyncRecord[] = [];
    const other = parseDb(raw);
    if (!other) return { got, ahead: liveCount() > 0 || dirty.size > 0 };
    const og = other.gen ?? 0;
    // A tab still holding the records from before this device's backup started over: ignore them.
    if (og < (db.gen ?? 0)) return { got, ahead: true };
    if (og > (db.gen ?? 0)) startedOverElsewhere(og);
    const theirDirty = new Set(other.dirty);
    // Unlink / a link in one tab moves the device to another key; the tabs hear about it at different times.
    const stored = normalizeKey(safeGet(keys.key) ?? '');
    const myTag = keyTag(cursorKey);
    // That tab's marks are about the key in use and this tab's about an older one: its marks are the true ones.
    const follow = other.k !== undefined && other.k !== myTag && other.k === keyTag(stored);
    // That tab has not heard of the move yet: what it calls backed up went to the old key's space only.
    const stale = other.k !== undefined && other.k !== myTag && myTag === keyTag(stored);
    for (const [id, r] of Object.entries(other.records)) {
      if (!r || typeof r !== 'object' || r.id !== id || typeof r.updatedAt !== 'number') continue;
      const mine = db.records[id];
      if (!mine || r.updatedAt > mine.updatedAt) {
        db.records[id] = r;
        if (theirDirty.has(id) || stale) dirty.add(id);
        else dirty.delete(id);
        got.push(r);
      } else if (r.updatedAt === mine.updatedAt) {
        if (theirDirty.has(id)) {
          if (follow || stale) dirty.add(id);
        } else if (!stale) dirty.delete(id); // the same version, which that tab (or a pull) has already backed up
      } else if (follow) dirty.add(id); // this tab's newer copy is not in the space now in use
    }
    let ahead = false;
    for (const [id, r] of Object.entries(db.records)) {
      const theirs = other.records[id];
      if (!theirs || theirs.updatedAt < r.updatedAt) {
        ahead = true;
        if (!follow) break;
        if (!theirs) dirty.add(id); // only this tab had it: not in the space now in use either
      }
    }
    if (follow) {
      cursorKey = stored;
      db.cursor = 0;
      live.stamp = null;
    }
    return { got, ahead };
  }
  /** After absorbing: the app hears about the records that changed (backupKeys apps get them from their own keys). */
  const absorbed = (got: SyncRecord[]) => {
    if (!got.length) return;
    emit();
    if (!opts.metaOnly) applied(got, 'sync');
  };

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let quotaWarned = false;
  /** "Erase and reload" is running: nothing more is written or synced from this page. */
  let frozen = false;
  const resetListeners = new Set<(keys: string[] | undefined) => void>();
  function persistNow() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    if (frozen) return;
    // Another tab wrote since this one last did: take its records first (its storage event may not be here yet).
    const cur = safeGet(keys.db);
    let got: SyncRecord[] = [];
    if (cur !== lastDbText) {
      if (cur === null) startedOverElsewhere(db.gen ?? 0, 0); // removed by another tab (an older app version forgetting)
      else got = absorb(cur).got;
    }
    db.dirty = [...dirty];
    db.k = keyTag(cursorKey);
    const text = JSON.stringify(db);
    const ok = safeSet(keys.db, text);
    if (ok) lastDbText = text;
    if (!ok && !quotaWarned) {
      quotaWarned = true;
      showToast({ message: opts.storageFullMessage ?? "This device's storage is full. Your latest changes are only in the cloud backup.", tone: 'warning' });
    }
    absorbed(got);
  }
  const persist = () => {
    if (frozen) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 150);
  };
  if (hasWindow) {
    window.addEventListener('pagehide', () => saveTimer && persistNow());
    document.addEventListener('visibilitychange', () => document.hidden && saveTimer && persistNow());
    // ErrorBoundary's "Erase and reload": the app's own handlers (backupKeys drops its records for the erased keys),
    // then nothing more from this page (the reload follows; a sync or a scan now would push the erase as deletions).
    window.addEventListener(RESET_SAVED_DATA_EVENT, (e: Event) => {
      const pats = (e as CustomEvent<ResetSavedDataDetail | null>).detail?.keys;
      const keysList = Array.isArray(pats) && pats.length ? pats.filter((x): x is string => typeof x === 'string') : undefined;
      for (const fn of resetListeners) {
        try {
          fn(keysList);
        } catch (err) {
          console.error('[backup] reset listener failed', err);
        }
      }
      paused = true;
      frozen = true;
      clearTimeout(saveTimer);
      clearTimeout(syncTimer);
    });
    window.addEventListener('storage', (e: StorageEvent) => {
      try { if (e.storageArea && e.storageArea !== window.localStorage) return; } catch { /* no storage */ }
      const all = e.key === null; // localStorage.clear() in another tab
      if (all || e.key === keys.db) {
        const cur = safeGet(keys.db);
        if (cur !== lastDbText) {
          if (cur === null) {
            startedOverElsewhere(db.gen ?? 0, 0);
            lastDbText = null;
            emit();
          } else {
            const { got, ahead } = absorb(cur);
            lastDbText = cur;
            if (ahead) persist();
            if (!got.length) emit(); // counts / "not backed up yet" may have changed
            absorbed(got);
          }
        }
      }
      if (all || e.key === keys.prefs) {
        const cur = safeGet(keys.prefs);
        if (cur !== null && cur !== lastPrefsText) {
          lastPrefsText = cur;
          if (mergePrefs(cur)) switchFlipped();
        }
      }
    });
  }

  function emit() {
    status = null;
    for (const l of listeners) l();
  }
  const applied = (recs: SyncRecord[], why: ApplyReason) => {
    if (!recs.length) return;
    for (const fn of appliedListeners) {
      try {
        fn(recs, why);
      } catch (e) {
        console.error('[backup] apply listener failed', e);
      }
    }
  };
  const runBefore = () => {
    for (const fn of beforeListeners) {
      try {
        fn();
      } catch (e) {
        console.error('[backup] beforeSync listener failed', e);
      }
    }
  };

  const store = (r: SyncRecord) => {
    db.records[r.id] = opts.metaOnly ? { id: r.id, kind: r.kind, updatedAt: r.updatedAt, ...(r.deleted ? { deleted: true } : {}), data: null } : r;
  };
  const dataFor = (r: SyncRecord): unknown => (r.deleted ? null : opts.metaOnly ? opts.dataOf?.(r) : r.data);
  const liveCount = () => Object.values(db.records).filter((r) => !r.deleted).length;

  function put(kind: string, id: string, data: unknown) {
    store({ id, kind, updatedAt: Math.max(Date.now(), (db.records[id]?.updatedAt ?? 0) + 1), data });
    dirty.add(id);
    persist();
    emit();
    scheduleSync();
  }
  function putIfLive(kind: string, id: string, data: unknown): boolean {
    if (db.records[id]?.deleted) return false;
    put(kind, id, data);
    return true;
  }
  function remove(id: string) {
    const old = db.records[id];
    if (!old || old.deleted) return;
    db.records[id] = { id, kind: old.kind, updatedAt: Math.max(Date.now(), old.updatedAt + 1), deleted: true, data: null };
    dirty.add(id);
    persist();
    emit();
    scheduleSync();
  }
  function newId(prefix: string) {
    const b = crypto.getRandomValues(new Uint8Array(9));
    return `${prefix}_${Array.from(b, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14)}`;
  }

  // ---------- key ----------
  const randomKey = () => randomCode(KEY_LENGTH, (n) => crypto.getRandomValues(new Uint8Array(n)));
  function getKey(): string {
    const k = normalizeKey(safeGet(keys.key) ?? '');
    if (k) return k;
    const fresh = randomKey();
    safeSet(keys.key, fresh);
    return fresh;
  }
  let tokenFor: { key: string; token: Promise<string> } | null = null;
  // Each takes the key it works for: a sync keeps the key it started with even if Unlink / a link in another tab
  // moves this device to another one while it runs (records sealed for one space never go up to another).
  const authToken = (key = getKey()): Promise<string> => {
    if (!opts.encrypt) return Promise.resolve(key);
    if (tokenFor?.key !== key) tokenFor = { key, token: authTokenFor(app, key) };
    return tokenFor.token;
  };
  let aesFor: { key: string; aes: Promise<CryptoKey> } | null = null;
  const aes = (key = getKey()) => {
    if (aesFor?.key !== key) aesFor = { key, aes: hkdf(key, `${app}:data`, 'aes') as Promise<CryptoKey> };
    return aesFor.aes;
  };
  async function seal(r: SyncRecord, data: unknown, key = getKey()): Promise<SyncRecord> {
    if (r.deleted) return { id: r.id, kind: r.kind, updatedAt: r.updatedAt, deleted: true, data: null };
    if (!opts.encrypt) return { id: r.id, kind: r.kind, updatedAt: r.updatedAt, data };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`${app}:${r.id}`) }, await aes(key), enc.encode(JSON.stringify(data))));
    const both = new Uint8Array(iv.length + ct.length);
    both.set(iv);
    both.set(ct, iv.length);
    return { id: r.id, kind: r.kind, updatedAt: r.updatedAt, data: { $e: b64(both) } };
  }
  async function open(r: SyncRecord, key = getKey()): Promise<SyncRecord | null> {
    if (r.deleted || !opts.encrypt) return r;
    const e = (r.data as { $e?: unknown } | null)?.$e;
    if (typeof e !== 'string') return null;
    try {
      const both = unb64(e);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: both.subarray(0, 12), additionalData: enc.encode(`${app}:${r.id}`) }, await aes(key), both.subarray(12));
      return { ...r, data: JSON.parse(new TextDecoder().decode(pt)) };
    } catch {
      return null;
    }
  }

  /** opts.migrate on a record from the network or a file (tombstones pass through). */
  const migrateRec = (r: SyncRecord | null): SyncRecord | null => {
    if (!r || r.deleted || !opts.migrate) return r;
    try {
      const m = opts.migrate(r);
      return m && m.id === r.id ? m : null;
    } catch {
      return null;
    }
  };

  // ---------- sync ----------
  const errorText = (e: unknown) => {
    if (e instanceof FetchError) {
      const code = (e.body as { error?: string } | undefined)?.error;
      if (code === 'space_full') return 'The cloud backup is full.';
      if (code === 'rate_limited') return 'Syncing too often. Trying again soon.';
      if (e.kind === 'network' || e.kind === 'timeout') return "Couldn't reach the cloud.";
    }
    return "Couldn't sync right now.";
  };

  let running: Promise<void> | null = null;
  let again = false;
  /** Records left out of the cloud (too big or not valid): counted so the status can say so instead of a console warning. */
  const tooBig = new Set<string>();
  /** A failed sync with changes waiting tries again by itself: 15 s, then every 30 s, while the page is shown (round 11:
   *  it used to wait for the next save, foreground or online event, so a server blip left changes on one device for hours).
   *  Round 12: the wait stops at 30 s (it grew to 2 min, so a restart that took a minute left changes waiting 2 more), and
   *  the network coming back or the page being shown again still syncs at once (start()'s listeners). */
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let failStreak = 0;
  /** During a key switch in 'adopt' mode: ids the backup already had. */
  let adopting: Set<string> | null = null;

  const worthSyncing = () => !lazy || prefs.used || db.cursor > 0 || (touched && (dirty.size > 0 || liveCount() > 0));
  // ---------- live sync ----------
  /**
   * stamp: the space's change stamp this device has synced up to (from the last /sync answer), for the key it was
   * read with. supported: null until the server answered /changed once; false = an older server (404), so the
   * regular 60 s pull stays the only pull.
   */
  const live: { stamp: { key: string; v: number } | null; supported: boolean | null; checking: boolean; failedUntil: number } = {
    stamp: null,
    supported: null,
    checking: false,
    failedUntil: 0,
  };
  /** While the cloud copy is being erased (account deletion): no sync may push records back up. */
  let paused = false;
  /** The page is being hidden or closed (flushOnLeave): pushes go out with keepalive. */
  let leaving = false;
  /** Bumped when this device forgets its backup: a sync that was already in flight must not write into the new state. */
  let epoch = 0;

  function syncNow(): Promise<void> {
    if (!prefs.enabled || paused) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        if (paused) break;
        runBefore();
        if (worthSyncing()) await runSync();
      } while (again);
    })().finally(() => (running = null));
    return running;
  }

  async function runSync() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      state = 'offline';
      emit();
      return;
    }
    state = 'syncing';
    emit();
    lastSyncStartAt = Date.now();
    const myEpoch = epoch;
    const got: SyncRecord[] = [];
    // Another tab linked / restored another key: this tab's cursor is the old key's, so pull the new one from the start.
    const syncKey = getKey();
    if (cursorKey !== syncKey) {
      // Take that tab's copy first: after an Unlink there, its marks say what the new space still needs.
      const cur = safeGet(keys.db);
      if (cur !== null && cur !== lastDbText) {
        const { got: theirs } = absorb(cur);
        lastDbText = cur;
        absorbed(theirs);
      }
    }
    if (cursorKey !== syncKey) {
      db.cursor = 0;
      cursorKey = syncKey;
    }
    try {
      const token = await authToken(syncKey);
      let rounds = 0;
      let more = true;
      while ((dirty.size || more) && rounds++ < 200) {
        const batch: SyncRecord[] = [];
        const sentAt = new Map<string, number>();
        let bytes = 0;
        for (const id of [...dirty]) {
          if (batch.length >= LIMITS.recordsPerRequest) break;
          const r = db.records[id];
          if (!r) {
            dirty.delete(id);
            continue;
          }
          const data = dataFor(r);
          if (!r.deleted && (data === undefined || data === null)) {
            dirty.delete(id);
            continue;
          }
          const wire = await seal(r, data, syncKey);
          const json = JSON.stringify(wire.data);
          const size = json.length;
          if (size > LIMITS.dataBytes) {
            // Too big for one record: it stays on this device (and in exported files).
            console.warn(`[backup] ${app}: record ${id} is ${size} bytes, over the ${LIMITS.dataBytes} limit; not backed up`);
            tooBig.add(id);
            dirty.delete(id);
            continue;
          }
          // A record the server would refuse (bad id or kind, data that isn't an object) fails the whole push with
          // 400 every time, so nothing would back up again: keep it on this device only, like an oversized one.
          if (!cleanRecord(wire, opts.kinds)) {
            console.warn(`[backup] ${app}: record ${id} (${r.kind}) is not a valid backup record; not backed up`);
            tooBig.add(id);
            dirty.delete(id);
            continue;
          }
          // The push budget is in UTF-8 bytes, as the server's body cap is: by characters, a batch of Hindi or
          // emoji text (2-3 bytes each) went over LIMITS.bodyBytes and every sync failed with 413 for good (and a
          // keepalive push over the browser's 64 KB cap failed too).
          const wireBytes = enc.encode(json).length;
          if (batch.length && bytes + wireBytes > LIMITS.pushBytes) break;
          bytes += wireBytes;
          batch.push(wire);
          sentAt.set(id, r.updatedAt);
        }
        if (epoch !== myEpoch || paused) {
          state = prefs.enabled ? 'idle' : 'off';
          return;
        }
        const res = await fetchJson<SyncResponse>(`${endpoint}/sync`, {
          method: 'POST',
          headers: { [keyHeader]: token },
          body: { since: db.cursor, records: batch },
          timeoutMs: 20000,
          retries: 1,
          // Leaving: let the push finish after the tab closes (browsers cap keepalive bodies at 64 KB).
          ...(leaving && bytes < 48_000 ? { keepalive: true } : {}),
        });
        // The device forgot its backup (or its cloud copy is being erased) while this request was out: drop the answer.
        if (epoch !== myEpoch || paused) {
          state = prefs.enabled ? 'idle' : 'off';
          return;
        }
        // Unlink (or a link in another tab) moved this device to another key while this request was out: what it sent
        // reached the old space only, so it stays "not backed up yet" for the new one, and so does anything newer it
        // brought back (this device had it when it left).
        const moved = normalizeKey(safeGet(keys.key) ?? '') !== syncKey;
        if (!moved) for (const [id, at] of sentAt) if (db.records[id]?.updatedAt === at) { dirty.delete(id); tooBig.delete(id); }
        for (const raw of res.records ?? []) {
          const clean = cleanRecord(raw, opts.kinds);
          const r = clean && migrateRec(await open(clean, syncKey));
          if (!r) continue;
          const local = db.records[r.id];
          if (adopting) adopting.add(r.id);
          if (adopting || !local || r.updatedAt > local.updatedAt || (r.updatedAt === local.updatedAt && !dirty.has(r.id))) {
            const same = !!local && local.updatedAt === r.updatedAt && !!local.deleted === !!r.deleted;
            store(r);
            if (moved && !r.deleted && !adopting) dirty.add(r.id);
            else dirty.delete(r.id);
            // A copy we already have (pulls overlap by a few seconds) is not news for the app.
            if (!same || adopting) got.push(r);
          }
        }
        if (typeof res.cursor === 'number' && cursorKey === syncKey) db.cursor = res.cursor;
        if (typeof res.changed === 'number' && cursorKey === syncKey) live.stamp = { key: syncKey, v: res.changed };
        more = !!res.more;
        if (moved) {
          again = true; // the next round syncs the key now in use
          break;
        }
        if (!batch.length && !more) break;
      }
      prefs.lastSyncAt = Date.now();
      prefs.used = true;
      savePrefs();
      lastError = undefined;
      live.failedUntil = 0;
      failStreak = 0;
      clearTimeout(retryTimer);
      state = prefs.enabled ? 'idle' : 'off'; // another tab may have turned it off meanwhile
      // The first real sync of this app's own key: offer it to the other apps (they adopt it if nothing stronger).
      if (family && !famPublishedAfterSync) {
        famPublishedAfterSync = true;
        setTimeout(() => void familyStep(true), 0);
      }
    } catch (e) {
      lastError = errorText(e);
      state = typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error';
      // A sync that keeps failing (space full, server down) is not retried by every live tick: once per 30 s.
      live.failedUntil = Date.now() + 30_000;
      if (cloud && prefs.enabled && dirty.size) {
        const wait = syncRetryWaitMs(retryAfterFailMs, failStreak++);
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          // Hidden: the visibilitychange listener syncs when the page comes back.
          if (typeof document !== 'undefined' && document.hidden) return;
          void syncNow();
        }, wait);
      }
      if (adopting) throw e;
    } finally {
      persistNow();
      emit();
      applied(got, adopting ? 'restore' : 'sync');
    }
  }

  async function liveCheck(): Promise<void> {
    if (live.supported === false || live.checking || running || paused || !prefs.enabled) return;
    if ((typeof document !== 'undefined' && document.hidden) || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (!worthSyncing() || Date.now() < live.failedUntil) return;
    live.checking = true;
    const myEpoch = epoch;
    try {
      const key = getKey();
      const res = await fetchJson<{ changed?: unknown }>(`${endpoint}/changed`, { headers: { [keyHeader]: await authToken() }, timeoutMs: 8000 });
      live.supported = true;
      const v = typeof res?.changed === 'number' && Number.isFinite(res.changed) ? res.changed : null;
      if (v === null || epoch !== myEpoch || key !== getKey()) return;
      if (!live.stamp || live.stamp.key !== key || live.stamp.v !== v) await syncNow();
    } catch (e) {
      if (e instanceof FetchError && e.status === 404) live.supported = false;
      // Anything else (offline, 429, 5xx): silent; the next tick or the regular pull catches up.
    } finally {
      live.checking = false;
    }
  }

  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the last sync went to the server (runSync), for scheduleSync's spacing. */
  let lastSyncStartAt = 0;
  /**
   * After a change: soon, so linked devices see it within seconds (several quick saves still go together). A change
   * made within SYNC_GAP_MS of the last sync waits until the gap is over, so an action that saves in steps (Eve saves an
   * evening as its title, stops and story arrive; backupKeys' 2 s scan finds each step) is one push, not 2–3. Nothing
   * waits longer than that: leaving the page (hidden, pagehide) pushes at once, and explicit syncNow() calls (open,
   * foreground, online, restore) are not spaced.
   */
  function scheduleSync(delay = 600) {
    if (!prefs.enabled) return;
    clearTimeout(syncTimer);
    const wait = Math.max(delay, lastSyncStartAt + syncGapMs - Date.now());
    syncTimer = setTimeout(() => void syncNow(), Math.min(wait, Math.max(delay, syncGapMs)));
  }

  function applyEnabled(on: boolean) {
    prefs.enabled = on;
    savePrefs(); // may take a newer switch from another tab
    state = prefs.enabled ? 'idle' : 'off';
    emit();
    if (prefs.enabled) void syncNow();
  }
  /** The person's switch: also every family app's. */
  function setEnabled(on: boolean) {
    if (!cloud) return;
    // Newer than any switch another tab made (even in the same millisecond): the person's latest click wins.
    const cur = safeGet(keys.prefs);
    if (cur !== null && cur !== lastPrefsText) {
      lastPrefsText = cur;
      mergePrefs(cur);
    }
    prefs.onAt = Math.max(Date.now(), prefs.onAt + 1);
    applyEnabled(on);
    void familyStep(true);
  }

  /** Switch this device to another key (a link code or the recovery key): see `switchMode`. */
  async function switchKey(raw: string): Promise<boolean> {
    const k = normalizeKey(raw);
    if (!k) return false;
    const ok = await moveToKey(k, true);
    if (ok) {
      // Linking / restoring turns the backup on: that is the person's switch too (or an older "off" elsewhere wins).
      prefs.at = prefs.onAt = Date.now();
      prefs.solo = false;
      prefs.shared = true; // a link or a restore: another device has (or had) this key
      savePrefs();
      emit();
      void familyStep(true);
    }
    return ok;
  }

  /**
   * One key switch at a time: a restore submitted twice, or the family adopting a key while the person restores
   * another, would otherwise run two adopt passes over each other (the second one's `adopting` set replaced the
   * first's, so records only on this device could be dropped from the push). Queued calls for the key that is
   * already in place return true at once.
   */
  let moveChain: Promise<unknown> = Promise.resolve();
  function moveToKey(k: string, byPerson: boolean): Promise<boolean> {
    const p = moveChain.then(() => moveToKeyNow(k, byPerson));
    moveChain = p.catch(() => undefined);
    return p;
  }

  /** `byPerson` turns the backup on (a link / restore); the family's key keeps this app's switch as it is. */
  async function moveToKeyNow(k: string, byPerson: boolean): Promise<boolean> {
    if (k === normalizeKey(safeGet(keys.key) ?? '')) return true;
    runBefore();
    await running?.catch(() => undefined);
    safeSet(keys.key, k);
    db.cursor = 0;
    cursorKey = k;
    cancelStaleCodes(k);
    if (byPerson) prefs.enabled = cloud;
    if (!prefs.enabled) {
      // Backup is off here: no network. Everything on this device goes up once it is turned on.
      for (const id of Object.keys(db.records)) dirty.add(id);
      savePrefs();
      persistNow();
      emit();
      return true;
    }
    prefs.used = true;
    savePrefs();
    if (switchMode === 'merge') {
      for (const id of Object.keys(db.records)) dirty.add(id);
      persistNow();
      emit();
      await syncNow();
      return true;
    }
    // adopt: pull the backup first (its copy wins), then push what only this device had.
    const local = Object.keys(db.records);
    dirty.clear();
    adopting = new Set();
    const seen = adopting;
    try {
      running = runSync();
      await running;
    } finally {
      running = null;
      adopting = null;
      // Also when the pull failed (network dropped mid-switch): the key is already switched, so without this the
      // records only on this device (and edits not yet backed up) were never pushed to it. They go up on the next
      // sync, newest copy winning for the ones the pull didn't reach.
      for (const id of local) if (!seen.has(id)) dirty.add(id);
      persistNow();
      emit();
    }
    await syncNow();
    return true;
  }

  /** Codes this page made, with the key each one hands out. */
  const madeCodes = new Map<string, string>();
  /** Codes this page already took down (kept in madeCodes: linkCodeWaiting still needs to know whose they were). */
  const cancelledCodes = new Set<string>();
  /**
   * Take this page's earlier codes down on the server (POST /link/cancel; best effort: a server from before it
   * answers 404 and the code just runs out). An unused code hands out the key it was made with for 10 minutes, so
   * after Unlink (or any key move) the old key could still be fetched with it, and a new code makes the last one
   * pointless. `which` picks codes by the key they were made with.
   */
  function cancelCodes(which: (madeWith: string) => boolean): void {
    if (!cloud) return;
    for (const [code, madeWith] of madeCodes) {
      if (cancelledCodes.has(code) || !which(madeWith)) continue;
      cancelledCodes.add(code);
      void fetchJson(`${endpoint}/link/cancel`, { method: 'POST', headers: { [keyHeader]: madeWith }, body: { code }, timeoutMs: 8000 }).catch(() => undefined);
    }
  }
  /** After a key move to `now`: codes made with any other key are taken down. */
  function cancelStaleCodes(now: string): void {
    cancelCodes((m) => m !== now);
  }
  async function createLinkCode() {
    runBefore();
    prefs.used = true;
    savePrefs();
    await syncNow();
    // The joining device needs the real key (encrypted spaces: the server only knows the derived token).
    const key = getKey();
    // A new code replaces the one shown before: that one comes down (the screen only ever shows the newest).
    cancelCodes(() => true);
    const made = await fetchJson<{ code: string; expiresAt: number }>(`${endpoint}/link/create`, { method: 'POST', headers: { [keyHeader]: key }, body: {}, timeoutMs: 12000 });
    if (made && typeof made.code === 'string') {
      madeCodes.set(normalizeLinkCode(made.code) ?? made.code, key);
      // Handing out the key: count it as shared at once (the "used?" check may never run if the screen closes).
      if (getKey() === key && prefs.shared !== true) {
        prefs.shared = true;
        savePrefs();
        emit();
      }
    }
    return made;
  }

  async function redeemLinkCode(code: string): Promise<boolean | null> {
    try {
      const { key } = await fetchJson<{ key: string }>(`${endpoint}/link/redeem`, { method: 'POST', body: { code }, timeoutMs: 12000 });
      return switchKey(key);
    } catch (e) {
      if (e instanceof FetchError && (e.body as { error?: string } | undefined)?.error === 'wrong_code') return null;
      throw e;
    }
  }

  async function linkCodeWaiting(code: string): Promise<boolean | null> {
    // This device left the key that code hands out (Unlink, or a link / restore here or in another tab): the server
    // would say "not waiting" for the new key, which reads as "used" (a false "Linked!"). Unknown instead.
    const id = normalizeLinkCode(code) ?? code;
    const madeWith = madeCodes.get(id);
    const key = getKey();
    if ((madeWith && madeWith !== key) || cancelledCodes.has(id)) return null;
    try {
      const { waiting } = await fetchJson<{ waiting: boolean }>(`${endpoint}/link/status`, { method: 'POST', headers: { [keyHeader]: key }, body: { code }, timeoutMs: 8000 });
      if (waiting === false && madeWith === key && getKey() === key && prefs.shared !== true) {
        prefs.shared = true; // another device took this key with the code
        savePrefs();
        emit();
      }
      return typeof waiting === 'boolean' ? waiting : null;
    } catch {
      return null;
    }
  }

  /**
   * Unlink (Mohit, 2026-12-04: "a way to unlink, so the apps can just be on their own"): this device leaves the
   * backup it shares with other devices and starts its own under a new private key, keeping a copy of everything it
   * has now (all of it goes up to the new key). The other devices keep the old key and everything in it; from now on
   * nothing syncs between them. The family's apps on this device follow (the newer key wins), so the whole device
   * unlinks, the same way linking one app links them all. Works offline: the copy goes up on the next sync.
   */
  /** The Unlink in progress: a second tap (or another caller) waits for it instead of making a second new key. */
  let unlinking: Promise<void> | null = null;
  function unlink(): Promise<void> {
    if (unlinking) return unlinking;
    const p = moveChain.then(async () => {
      runBefore();
      await running?.catch(() => undefined);
      const k = randomKey();
      safeSet(keys.key, k);
      db.cursor = 0;
      cursorKey = k;
      live.stamp = null;
      // A fresh space has none of this device's records: send every live one (deletions there are nothing to undo).
      for (const r of Object.values(db.records)) if (!r.deleted) dirty.add(r.id);
      prefs.at = Math.max(Date.now(), prefs.at + 1);
      prefs.solo = false;
      prefs.used = true;
      prefs.shared = false; // the new key is this device's alone
      savePrefs();
      persistNow();
      emit();
      cancelStaleCodes(k); // a code shown before would still hand out the key this device just left
      void familyStep(true);
      await syncNow();
    });
    moveChain = p.catch(() => undefined);
    unlinking = p.finally(() => (unlinking = null));
    return unlinking;
  }

  // ---------- backup family (docs/backup-family.md) ----------
  const family = cloud && opts.family !== false && hasWindow;
  let transport: FamilyTransport | null = null;
  let famRunning: Promise<void> | null = null;
  /** A forced step asked for while one was running (Unlink's new key): run once more right after it. */
  let famAgain = false;
  let famLast = 0;
  let famPublishedAfterSync = false;
  /** This app's key if it has really used one (a key nobody synced with and no records is not worth sharing). */
  const usedKey = () => {
    const k = normalizeKey(safeGet(keys.key) ?? '');
    return k && (prefs.used || db.cursor > 0 || (touched && (liveCount() > 0 || dirty.size > 0))) ? k : null;
  };
  function familyStep(force: boolean): Promise<void> {
    if (!family || prefs.solo) return Promise.resolve();
    if (famRunning) {
      if (force) famAgain = true;
      return famRunning;
    }
    if (!force && Date.now() - famLast < 5 * 60_000) return Promise.resolve();
    famLast = Date.now();
    famRunning = (async () => {
      try {
        transport ??= opts.familyTransport ?? defaultFamilyTransport(endpoint);
        const f = mergeFamily(await transport.read());
        const plan = planFamily({ key: usedKey(), at: prefs.at, on: prefs.enabled, onAt: prefs.onAt }, f);
        if (plan.adoptKey && (await moveToKey(plan.adoptKey, false))) {
          prefs.at = plan.at;
          // A key another app here linked or restored (at > 0) may be on other devices; at 0 is one an app here made.
          // (An Unlink in another app also has at > 0: Unlink then shows here too, which only costs a needless offer.)
          prefs.shared = plan.at > 0;
          savePrefs();
          emit();
        }
        if (plan.setOn !== null) {
          prefs.onAt = plan.onAt;
          if (plan.setOn !== prefs.enabled) applyEnabled(plan.setOn);
          else savePrefs();
        }
        const famKey = `${app}:backup:family:v1`;
        const write = transport.perApp ? plan.own : plan.publish;
        if (write && (!transport.perApp || safeGet(famKey) !== JSON.stringify(write))) {
          await transport.write(write);
          if (transport.perApp) safeSet(famKey, JSON.stringify(write));
        }
      } catch (e) {
        console.warn('[backup] family', (e as Error)?.message ?? e);
      } finally {
        famRunning = null;
        if (famAgain) {
          famAgain = false;
          setTimeout(() => void familyStep(true), 0);
        }
      }
    })();
    return famRunning;
  }

  let started = false;
  /**
   * Leaving the app (tab hidden or closed, phone switched apps): push what is waiting now instead of 0.6 s later,
   * when the page may be frozen or gone (with no polling, the other devices would only see the change after this
   * one is opened again). Runs the beforeSync hooks first (backupKeys looks for key changes every 2 s); nothing
   * waiting means no request. The push is sent with keepalive so it can finish after the tab closes.
   */
  function flushOnLeave() {
    if (!prefs.enabled || paused || frozen) return;
    runBefore();
    if (!dirty.size) return;
    clearTimeout(syncTimer);
    leaving = true;
    void syncNow();
  }
  function start() {
    if (!hasWindow || started) return;
    started = true;
    if (!cloud) return;
    void familyStep(true).finally(() => void syncNow());
    window.addEventListener('online', () => void syncNow());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return flushOnLeave();
      leaving = false;
      void familyStep(false).finally(() => void syncNow());
    });
    window.addEventListener('pagehide', flushOnLeave);
    // No timers by default (sync on open / foreground / online only). Opt-in: a regular pull, and a live check.
    if (pullEveryMs > 0) setInterval(() => {
      if (document.hidden) return;
      if (liveEveryMs > 0 && live.supported === true && Date.now() - prefs.lastSyncAt < SAFETY_PULL_MS) return;
      void syncNow();
    }, pullEveryMs);
    if (liveEveryMs > 0) setInterval(() => void liveCheck(), liveEveryMs);
  }

  function forgetDevice() {
    epoch++;
    clearTimeout(saveTimer);
    clearTimeout(syncTimer);
    for (const k of [keys.db, keys.key, keys.prefs, `${app}:backup:seen:v1`, `${app}:backup:family:v1`]) safeRemove(k);
    // An empty copy that says when the backup started over: the app's other tabs drop their records (and their old
    // copies can't be written back) instead of putting the forgotten records here again.
    db = { records: {}, dirty: [], cursor: 0, gen: Math.max(Date.now(), (db.gen ?? 0) + 1) };
    dirty.clear();
    cursorKey = null;
    lastPrefsText = null;
    if (safeSet(keys.db, JSON.stringify(db))) lastDbText = JSON.stringify(db);
    prefs.lastSyncAt = 0;
    prefs.used = false;
    prefs.at = 0;
    prefs.onAt = 0;
    prefs.shared = false;
    // Leave the family here until the person links or restores again (or this would rejoin at once).
    prefs.solo = family;
    if (family) savePrefs();
    prefs.enabled = cloud && (opts.defaultEnabled ?? true);
    state = prefs.enabled ? 'idle' : 'off';
    lastError = undefined;
    emit();
  }
  function dropLocal(ids: string[]) {
    let any = false;
    for (const id of ids) {
      if (db.records[id] || dirty.has(id)) any = true;
      delete db.records[id];
      dirty.delete(id);
    }
    if (!any) return;
    // A fresh pull brings them back (this device no longer has them, and nothing told the cloud they were deleted).
    db.cursor = 0;
    const wasFrozen = frozen;
    frozen = false;
    persistNow();
    frozen = wasFrozen;
    emit();
  }
  async function eraseCloud() {
    // No sync may run between the erase and forgetting the device: a debounced push (or the minute pull) landing
    // after the erase would put this device's records back into the "deleted" backup.
    paused = true;
    clearTimeout(syncTimer);
    try {
      // A key move already asked for (Unlink, a link, the family adopting a key) finishes first, so the erase reaches
      // the key this device ends up on and never the one it is leaving (the other devices' backup).
      await moveChain;
      await running?.catch(() => undefined);
      if (cloud && (prefs.used || db.cursor > 0)) {
        await fetchJson(`${endpoint}/erase`, { method: 'POST', headers: { [keyHeader]: await authToken() }, body: {}, timeoutMs: 20000, retries: 1 });
      }
      // A code this page showed still hands out the erased key (stored raw on the server) for up to 10 minutes.
      cancelCodes(() => true);
      forgetDevice();
    } finally {
      paused = false;
    }
  }

  // ---------- files ----------
  async function exportFile(): Promise<BackupFile> {
    runBefore();
    const records: SyncRecord[] = [];
    for (const r of Object.values(db.records)) {
      if (r.deleted) continue;
      const data = dataFor(r);
      if (data === undefined || data === null) continue;
      records.push({ id: r.id, kind: r.kind, updatedAt: r.updatedAt, data });
    }
    return { format: 'mg-backup', version: 1, app, exportedAt: new Date().toISOString(), records };
  }
  async function downloadFile() {
    const file = await exportFile();
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${app}-backup-${file.exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function importFile(file: Blob) {
    const parsed = parseBackupFile(await file.text(), app, opts.kinds);
    if (!Array.isArray(parsed)) return parsed;
    if (!parsed.length) return { error: 'empty' as const };
    runBefore();
    const now = Date.now();
    const done: SyncRecord[] = [];
    for (const raw of parsed) {
      const r = migrateRec(raw);
      if (!r) continue;
      const rec = { ...r, updatedAt: Math.max(now, (db.records[r.id]?.updatedAt ?? 0) + 1) };
      store(rec);
      dirty.add(r.id);
      done.push(rec);
    }
    persistNow();
    emit();
    applied(done, 'restore');
    scheduleSync(300);
    return { imported: done.length };
  }

  const backup: Backup = {
    app,
    options: opts,
    status: () =>
      (status ??= {
        state,
        lastSyncAt: prefs.lastSyncAt,
        enabled: prefs.enabled,
        pending: dirty.size,
        count: liveCount(),
        cloud,
        shared: prefs.shared,
        ...(tooBig.size ? { tooBig: tooBig.size } : {}),
        ...(lastError ? { error: lastError } : {}),
      }),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onApplied(fn) {
      appliedListeners.add(fn);
      return () => appliedListeners.delete(fn);
    },
    beforeSync(fn) {
      beforeListeners.add(fn);
      return () => beforeListeners.delete(fn);
    },
    get: (id) => db.records[id],
    all: () => Object.values(db.records),
    live: <T,>(kind: string) => Object.values(db.records).filter((r) => r.kind === kind && !r.deleted && r.data).map((r) => r.data as T),
    put,
    putIfLive,
    remove,
    newId,
    getKey,
    switchKey,
    syncNow,
    scheduleSync,
    setEnabled,
    createLinkCode,
    redeemLinkCode,
    linkCodeWaiting,
    unlink,
    liveCheck,
    start,
    syncFamily: () => familyStep(true),
    exportFile,
    downloadFile,
    importFile,
    eraseCloud,
    forgetDevice,
    dropLocal,
    onReset(fn) {
      resetListeners.add(fn);
      return () => resetListeners.delete(fn);
    },
  };
  return backup;
}

/** Short status line, e.g. "Backed up 3m ago". */
// backupLabel lives in ./backupLabel (no engine code), so the header's button stays light.
export { backupLabel } from './backupLabel';

// ---------- existing localStorage keys ----------

export interface BackupKeySpec {
  /** The exact localStorage key (with any ':v1' suffix the app's hook adds). */
  key: string;
  /**
   * The value is a JSON array of items with ids: back up each item as its own record, so two devices that each add
   * items keep both. Return the item's stable id (string or number).
   */
  itemId?: (item: any) => string | number | undefined | null;
  /** The value is a JSON object map: back up each property as its own record (e.g. saved wheels by name). */
  map?: boolean;
  /**
   * The app re-reads this key on 'storage' events, so changes synced in the background reach its in-memory state.
   * Without it (the default) the kit assumes the app may write an old copy back (it read the key once at start) and
   * repairs that write: items that arrived in the background are put back, items deleted in the background stay
   * deleted, and a plain key keeps the newer value, until the next page load.
   */
  live?: boolean;
  /**
   * Upgrade a value synced from another device or a file before it is written to localStorage (another device may
   * run an older app version with an older shape): the whole key's parsed JSON, or one item of an itemId list / map.
   * Return the value to store, or undefined to skip it (a throw counts as undefined). Plain keys that aren't JSON
   * are passed as the raw string.
   */
  migrate?: (value: unknown) => unknown;
}

export interface BackupKeysOptions {
  keys: (string | BackupKeySpec)[];
  /**
   * After a restore / link / import changed these keys. Default: reload the page (most apps read localStorage once
   * at start). Background syncs from another device always fire 'storage' events for the changed keys instead, which
   * the kit's useLocalStorage (and any 'storage' listener) picks up.
   */
  onRestore?: (keys: string[]) => void;
  /** How often to look for changes (ms). Default 2000. */
  scanEveryMs?: number;
}

/** 53-bit FNV-1a-ish string hash (two 32-bit lanes), hex. Only used to notice changes and to name records. */
export function hashString(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Three-way merge of JSON objects by top-level field: `local` is an edit of `base` made without knowing `remote`
 * (the newer copy that came in meanwhile). Fields local changed (or added / removed) are local's, the rest are
 * remote's. undefined when the values aren't all objects, or when nothing of remote's would survive (local wins).
 */
export function merge3(base: unknown, remote: unknown, local: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(remote) || !isPlainObject(local)) return undefined;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const out: Record<string, unknown> = { ...remote };
  let keptRemote = false;
  for (const k of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    const has = Object.prototype.hasOwnProperty.call(local, k);
    if (!same(local[k], base[k]) || (has !== Object.prototype.hasOwnProperty.call(base, k))) {
      if (has) Object.defineProperty(out, k, { value: local[k], enumerable: true, writable: true, configurable: true });
      else delete out[k];
    } else if (!same(local[k], remote[k])) keptRemote = true;
  }
  return keptRemote ? out : undefined;
}

/** merge3 on stored JSON text; null when it doesn't apply. */
function mergeJsonText(base: string, remote: string, local: string): string | null {
  try {
    const m = merge3(JSON.parse(base), JSON.parse(remote), JSON.parse(local));
    return m === undefined ? null : JSON.stringify(m);
  } catch {
    return null;
  }
}

const slug = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 40);

interface KeyRec {
  key: string;
  /** whole key: the raw string. */
  raw?: string;
  /** list / map: the item, its position and (map) its property name. */
  item?: unknown;
  pos?: number;
  name?: string;
}

/**
 * Back up existing localStorage keys without changing how the app stores them. Plain keys are one record each
 * (the newest copy wins); `itemId` lists and `map` objects are one record per item, so devices merge.
 */
export function backupKeys(backup: Backup, options: BackupKeysOptions): { scan: () => void; stop: () => void } {
  if (!backup.options.metaOnly) throw new Error('backupKeys needs createBackup({ metaOnly: true })');
  const specs: BackupKeySpec[] = options.keys.map((k) => (typeof k === 'string' ? { key: k } : k));
  const hasWindow = typeof window !== 'undefined';
  const seenKey = `${backup.app}:backup:seen:v1`;
  /** key → hash of the raw value (whole) or itemRecordId → hash (lists / maps). */
  let seen: Record<string, string> = {};
  try {
    const v = JSON.parse(safeGet(seenKey) || '{}') as unknown;
    seen = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch {
    seen = {};
  }
  const lastRaw = new Map<string, string | null>();
  /** Background changes the app's in-memory copy may not know about (non-live keys, this page load only). */
  // prev / base: what the app's in-memory copy holds (hash / value); item / raw: the newer copy that came in.
  const bgAdded = new Map<string, { item: unknown; pos: number; name?: string; prev?: string; base?: unknown }>();
  const bgDeleted = new Map<string, string>();
  const bgWhole = new Map<string, { prev: string; raw: string; base: string | null }>();
  const saveSeen = () => safeSet(seenKey, JSON.stringify(seen));
  // Keys whose saved value could not be read on this page (this scan, or keepUnreadable from the app's read): the
  // next value there is the app's default written over it, not the person emptying it. Its items / whole value are
  // then fetched back from the cloud (dropLocal) instead of being deleted everywhere; once per key per page load.
  const broken = new Set<string>();
  const restored = new Set<string>();
  const looksEmpty = (raw: string) => /^\s*(?:null|\[\s*\]|\{\s*\}|""|)\s*$/.test(raw);
  const restore: string[] = [];
  const wasUnreadable = (key: string) => {
    const a = broken.delete(key);
    return takeUnreadable(key) || a; // both cleared
  };

  // Plain keys are named by their slug (unchanged for every key in use: all short and distinct); a key whose slug is
  // cut short or matches another key's (`a:b` and `a-b`) gets a hash in its name so the two never share a record.
  const slugCount = new Map<string, number>();
  for (const sp of specs) slugCount.set(slug(sp.key), (slugCount.get(slug(sp.key)) ?? 0) + 1);
  const wholeId = (spec: BackupKeySpec) =>
    spec.key.length <= 40 && slugCount.get(slug(spec.key)) === 1 ? `k_${slug(spec.key)}`.padEnd(6, '_') : `k_${slug(spec.key).slice(0, 30)}_${hashString(spec.key)}`;
  const itemRecId = (spec: BackupKeySpec, id: string) => `i_${hashString(spec.key).slice(0, 8)}_${hashString(id)}`;
  const isItems = (s: BackupKeySpec) => !!s.itemId || !!s.map;
  const parses = (raw: string) => {
    try { JSON.parse(raw); return true; } catch { return false; }
  };

  const itemsOf = (spec: BackupKeySpec, raw: string | null): Map<string, { item: unknown; pos: number; name?: string }> | null => {
    const out = new Map<string, { item: unknown; pos: number; name?: string }>();
    if (raw == null) return out;
    let v: unknown;
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
    if (spec.itemId) {
      if (!Array.isArray(v)) return null;
      v.forEach((item, pos) => {
        // A null / damaged row (Settlers' settlers:saved:v1 held a null and its itemId threw: the splash never went)
        // is skipped, never backed up, and never stops the rest.
        let id: unknown;
        try {
          id = item === null || item === undefined ? undefined : spec.itemId!(item);
        } catch {
          return;
        }
        if (id === undefined || id === null || id === '') return;
        out.set(itemRecId(spec, String(id)), { item, pos });
      });
    } else {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
      Object.entries(v as Record<string, unknown>).forEach(([name, item], pos) => out.set(itemRecId(spec, name), { item, pos, name }));
    }
    return out;
  };

  const serialize = (spec: BackupKeySpec, rows: [string, { item: unknown; pos: number; name?: string }][]) =>
    JSON.stringify(spec.map ? Object.fromEntries(rows.map(([, it]) => [it.name ?? '', it.item])) : rows.map(([, it]) => it.item));
  const announce = (key: string) => {
    if (!hasWindow) return;
    try {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: safeGet(key), storageArea: localStorage }));
    } catch {
      /* old browsers */
    }
  };

  function scan() {
    let changed = false;
    for (const spec of specs) {
      let raw = safeGet(spec.key);
      if (lastRaw.has(spec.key) && lastRaw.get(spec.key) === raw) continue;
      lastRaw.set(spec.key, raw);
      if (!isItems(spec)) {
        const id = wholeId(spec);
        if (raw != null && /^\s*[[{]/.test(raw) && !parses(raw)) {
          // Half-written / damaged JSON: never back it up over the good copy.
          broken.add(spec.key);
          keepUnreadable(spec.key, raw);
          continue;
        }
        const wasBroken = wasUnreadable(spec.key);
        if (wasBroken && (raw == null || looksEmpty(raw)) && seen[id] && !restored.has(spec.key)) {
          restored.add(spec.key);
          delete seen[id];
          lastRaw.delete(spec.key);
          restore.push(id);
          changed = true;
          continue;
        }
        const bg = bgWhole.get(spec.key);
        if (bg && (raw == null ? '' : hashString(raw)) === bg.prev) {
          // The app wrote back the value it had before a background change: keep the newer one.
          safeSet(spec.key, bg.raw);
          lastRaw.set(spec.key, bg.raw);
          announce(spec.key);
          continue;
        }
        // The app changed its old copy (it read the key before the background change): when both are JSON objects,
        // merge field by field: the fields the app changed are its own, the others keep the background change.
        const merged = bg && raw != null && bg.base != null ? mergeJsonText(bg.base, bg.raw, raw) : null;
        if (bg && merged !== null && raw != null) {
          bgWhole.set(spec.key, { prev: hashString(raw), raw: merged, base: raw });
          safeSet(spec.key, merged);
          lastRaw.set(spec.key, merged);
          raw = merged;
          announce(spec.key);
        } else bgWhole.delete(spec.key);
        const h = raw == null ? '' : hashString(raw);
        if ((seen[id] ?? '') === h) continue;
        seen[id] = h;
        changed = true;
        if (raw == null) backup.remove(id);
        else backup.put('key', id, { key: spec.key } satisfies KeyRec);
        continue;
      }
      let items = itemsOf(spec, raw);
      if (!items) {
        // Not the shape we expect: leave it alone (and keep it aside before the app writes its default over it).
        broken.add(spec.key);
        if (raw != null) keepUnreadable(spec.key, raw);
        continue;
      }
      const prefix = itemRecId(spec, '').slice(0, 11);
      if ((wasUnreadable(spec.key)) && !restored.has(spec.key)) {
        const gone = Object.keys(seen).filter((rid) => rid.startsWith(prefix) && !items!.has(rid));
        if (gone.length) {
          // The app's default (or a few new rows) over a list it couldn't read: bring the old rows back, never
          // tombstone them on every device.
          restored.add(spec.key);
          for (const rid of gone) delete seen[rid];
          restore.push(...gone);
          changed = true;
        }
      }
      if (!spec.live && (bgAdded.size || bgDeleted.size)) {
        // Repair a write from an old in-memory copy (see BackupKeySpec.live).
        let fixed = false;
        const rows = [...items.entries()];
        for (const [rid, it] of bgAdded) {
          if (!rid.startsWith(prefix)) continue;
          const have = items.get(rid);
          if (!have) {
            rows.push([rid, it]);
            fixed = true;
          } else if (it.prev && hashString(JSON.stringify(have.item)) === it.prev) {
            // The old version of an item that changed in the background: keep the new one.
            const i = rows.findIndex(([r]) => r === rid);
            rows[i] = [rid, { item: it.item, pos: have.pos, ...(it.name !== undefined ? { name: it.name } : {}) }];
            fixed = true;
          } else {
            // The app edited its old copy of that item: merge field by field (objects), else the app's edit wins.
            const m = it.prev ? merge3(it.base, it.item, have.item) : undefined;
            if (m === undefined) bgAdded.delete(rid);
            else {
              const i = rows.findIndex(([r]) => r === rid);
              rows[i] = [rid, { item: m, pos: have.pos, ...(have.name !== undefined ? { name: have.name } : {}) }];
              bgAdded.set(rid, { ...it, item: m, prev: hashString(JSON.stringify(have.item)), base: have.item });
              fixed = true;
            }
          }
        }
        for (const [rid, h] of bgDeleted) {
          if (!rid.startsWith(prefix)) continue;
          const i = rows.findIndex(([r]) => r === rid);
          if (i < 0) bgDeleted.delete(rid);
          else if (hashString(JSON.stringify(rows[i]![1].item)) === h) {
            rows.splice(i, 1);
            fixed = true;
          } else bgDeleted.delete(rid);
        }
        if (fixed) {
          rows.sort((a, b) => a[1].pos - b[1].pos);
          const next = serialize(spec, rows);
          if (safeSet(spec.key, next)) {
            raw = next;
            lastRaw.set(spec.key, raw);
            items = itemsOf(spec, raw) ?? items;
            announce(spec.key);
          } else {
            // Storage full: give the repair up (what's stored stays the truth; pushing the unsaved rows would read
            // the old data back from storage).
            for (const rid of [...bgAdded.keys()]) if (rid.startsWith(prefix)) bgAdded.delete(rid);
            for (const rid of [...bgDeleted.keys()]) if (rid.startsWith(prefix)) bgDeleted.delete(rid);
          }
        }
      }
      for (const [rid, it] of items) {
        const h = hashString(JSON.stringify(it.item));
        if (seen[rid] === h) continue;
        seen[rid] = h;
        changed = true;
        backup.put('item', rid, { key: spec.key } satisfies KeyRec);
      }
      for (const rid of Object.keys(seen)) {
        if (rid.startsWith(prefix) && !items.has(rid)) {
          delete seen[rid];
          changed = true;
          backup.remove(rid);
        }
      }
    }
    if (changed) saveSeen();
    if (restore.length) backup.dropLocal(restore.splice(0));
  }

  /** Data for a record, read from localStorage at push / export time. */
  const dataOf = (rec: SyncRecord): KeyRec | undefined => {
    for (const spec of specs) {
      if (!isItems(spec)) {
        if (wholeId(spec) !== rec.id) continue;
        const raw = safeGet(spec.key);
        return raw == null ? undefined : { key: spec.key, raw };
      }
      if (!rec.id.startsWith(itemRecId(spec, '').slice(0, 11))) continue;
      const it = itemsOf(spec, safeGet(spec.key))?.get(rec.id);
      if (it) return { key: spec.key, item: it.item, pos: it.pos, ...(it.name !== undefined ? { name: it.name } : {}) };
    }
    return undefined;
  };
  (backup.options as BackupOptions).dataOf = dataOf;

  /** spec.migrate on a whole key's synced value (JSON parsed, or the raw string); null = skip. */
  const migrateRaw = (spec: BackupKeySpec, raw: string): string | null => {
    if (!spec.migrate) return raw;
    let v: unknown = raw;
    let json = true;
    try { v = JSON.parse(raw); } catch { json = false; }
    try {
      const m = spec.migrate(v);
      if (m === undefined) return null;
      return json || typeof m !== 'string' ? JSON.stringify(m) : m;
    } catch {
      return null;
    }
  };
  const migrateItem = (spec: BackupKeySpec, item: unknown): unknown => {
    if (!spec.migrate) return item;
    try { return spec.migrate(item); } catch { return undefined; }
  };

  function applyRemote(records: SyncRecord[], why: ApplyReason) {
    const touched = new Set<string>();
    const byKey = new Map<string, SyncRecord[]>();
    for (const r of records) {
      const spec = specs.find((s) => (isItems(s) ? r.id.startsWith(itemRecId(s, '').slice(0, 11)) : wholeId(s) === r.id));
      if (!spec) continue;
      if (!isItems(spec)) {
        const d = r.data as KeyRec | null;
        const before = safeGet(spec.key);
        const incoming = typeof d?.raw === 'string' ? migrateRaw(spec, d.raw) : null;
        if (r.deleted) safeRemove(spec.key);
        else if (incoming !== null) safeSet(spec.key, incoming);
        else continue;
        const raw = safeGet(spec.key);
        seen[r.id] = raw == null ? '' : hashString(raw);
        lastRaw.set(spec.key, raw);
        touched.add(spec.key);
        if (why === 'sync' && !spec.live && raw !== null && raw !== before) bgWhole.set(spec.key, { prev: before == null ? '' : hashString(before), raw, base: before });
      } else {
        byKey.set(spec.key, [...(byKey.get(spec.key) ?? []), r]);
      }
    }
    for (const [key, recs] of byKey) {
      const spec = specs.find((s) => s.key === key)!;
      const curRaw = safeGet(key);
      const cur = itemsOf(spec, curRaw) ?? new Map();
      if (curRaw != null && !itemsOf(spec, curRaw)) {
        keepUnreadable(key, curRaw); // kept aside; what lands now is the cloud's good copy, not a default
        wasUnreadable(key);
      }
      const rows = new Map([...cur].map(([id, it]) => [id, { ...it, at: backup.get(id)?.updatedAt ?? 0 }]));
      const bg = why === 'sync' && !spec.live;
      for (const r of recs) {
        const d = r.data as KeyRec | null;
        if (r.deleted) {
          const old = rows.get(r.id);
          if (bg && old) bgDeleted.set(r.id, hashString(JSON.stringify(old.item)));
          bgAdded.delete(r.id);
          rows.delete(r.id);
        } else if (d && 'item' in d) {
          const item = migrateItem(spec, d.item);
          if (item === undefined) continue;
          const row = { item, pos: typeof d.pos === 'number' ? d.pos : 0, ...(d.name !== undefined ? { name: d.name } : {}) };
          const old = rows.get(r.id);
          rows.set(r.id, { ...row, at: r.updatedAt });
          const prev = old ? hashString(JSON.stringify(old.item)) : undefined;
          if (bg && prev !== hashString(JSON.stringify(item))) bgAdded.set(r.id, { ...row, ...(prev ? { prev, base: old!.item } : {}) });
          bgDeleted.delete(r.id);
        }
      }
      const ordered = [...rows.entries()].sort((a, b) => a[1].pos - b[1].pos || b[1].at - a[1].at);
      let value: unknown;
      if (spec.map) value = Object.fromEntries(ordered.map(([, it]) => [it.name ?? '', it.item]));
      else value = ordered.map(([, it]) => it.item);
      const raw = JSON.stringify(value);
      if (!safeSet(key, raw)) {
        // Storage full: nothing changed here, so nothing may look changed either (seen hashes describing data that
        // never landed made the next scan push the old items back as newest and tombstone the new ones everywhere).
        for (const r of recs) { bgAdded.delete(r.id); bgDeleted.delete(r.id); }
        continue;
      }
      lastRaw.set(key, raw);
      const fresh = itemsOf(spec, raw) ?? new Map();
      const prefix = itemRecId(spec, '').slice(0, 11);
      for (const rid of Object.keys(seen)) if (rid.startsWith(prefix)) delete seen[rid];
      for (const [rid, it] of fresh) seen[rid] = hashString(JSON.stringify(it.item));
      touched.add(key);
    }
    saveSeen();
    if (!touched.size || !hasWindow) return;
    const keys = [...touched];
    if (why === 'restore') {
      if (options.onRestore) options.onRestore(keys);
      else setTimeout(() => location.reload(), 1200);
      return;
    }
    for (const key of keys) {
      try {
        window.dispatchEvent(new StorageEvent('storage', { key, newValue: safeGet(key), storageArea: localStorage }));
      } catch {
        /* old browsers */
      }
    }
  }

  // "Erase and reload" (ErrorBoundary) on some of these keys: forget their records and seen hashes on this device
  // only, and stop scanning. Before: the next scan saw the erased keys gone and pushed their deletion everywhere.
  const offReset = backup.onReset((patterns) => {
    clearInterval(timer);
    forgetKeys(patterns);
  });
  function forgetKeys(patterns: readonly string[] | undefined) {
    const ids: string[] = [];
    for (const spec of specs) {
      if (!matchesKeyPattern(spec.key, patterns)) continue;
      if (!isItems(spec)) ids.push(wholeId(spec));
      else {
        const prefix = itemRecId(spec, '').slice(0, 11);
        for (const rid of new Set([...Object.keys(seen), ...backup.all().map((r) => r.id)])) if (rid.startsWith(prefix)) ids.push(rid);
      }
      lastRaw.delete(spec.key);
    }
    if (!ids.length) return;
    for (const id of ids) delete seen[id];
    saveSeen();
    backup.dropLocal(ids);
  }
  // mg-boot.js's "Reset saved data" (a start-up error before the app mounted, so no reset event was heard): the
  // keys it erased, forgotten here the same way before the first scan could push their deletion everywhere.
  const bootReset = safeGet('mg:boot-reset', 'session');
  if (bootReset != null) {
    safeRemove('mg:boot-reset', 'session');
    try {
      const erased = JSON.parse(bootReset) as unknown;
      if (Array.isArray(erased)) {
        const keys = erased.filter((k): k is string => typeof k === 'string');
        if (keys.length) forgetKeys(keys);
      }
    } catch {
      /* ignore */
    }
  }
  const offBefore = backup.beforeSync(scan);
  const offApplied = backup.onApplied(applyRemote);
  scan();
  let timer: ReturnType<typeof setInterval> | undefined;
  // Same-tab writes from another kit hook / other tabs.
  const onStorage = (e: StorageEvent) => {
    if (e.storageArea === localStorage && specs.some((s) => s.key === e.key)) lastRaw.delete(e.key!);
  };
  if (hasWindow) {
    timer = setInterval(() => {
      if (document.hidden) return;
      const before = backup.status().pending;
      scan();
      if (backup.status().pending > before) backup.scheduleSync(600);
    }, options.scanEveryMs ?? 2000);
    (timer as { unref?: () => void }).unref?.();
    window.addEventListener('storage', onStorage);
  }
  return {
    scan,
    stop() {
      offBefore();
      offApplied();
      offReset();
      clearInterval(timer);
      if (hasWindow) window.removeEventListener('storage', onStorage);
    },
  };
}

/** createBackup({ metaOnly: true, ... }) + backupKeys(...) in one call, for apps that keep their data in localStorage keys. */
export function createKeyBackup(opts: Omit<BackupOptions, 'metaOnly' | 'dataOf'> & BackupKeysOptions): Backup {
  const { keys, onRestore, scanEveryMs, ...rest } = opts;
  const backup = createBackup({ waitForTouch: true, ...rest, metaOnly: true, kinds: ['key', 'item'] });
  backupKeys(backup, { keys, ...(onRestore ? { onRestore } : {}), ...(scanEveryMs ? { scanEveryMs } : {}) });
  return backup;
}
