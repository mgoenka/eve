/* generated from app-platform/server-kit/credits — edit there and re-sync. */
// Firestore implementation of CreditStore. Auth = ADC (Cloud Run runtime service account; locally
// `gcloud auth application-default login`), or the emulator when FIRESTORE_EMULATOR_HOST is set.
//
// aiCreditAccounts/{walletKey}                    { kind, app, id, balance, holds{}, totals{}, createdAt, updatedAt }
//   walletKey = "android:<package>:<appUserId>" or "web:<walletId>" (shared by every *.mohitgoenka.com app)
// aiCreditAccounts/{walletKey}/ledger/{autoId}    append-only LedgerEntry (never updated or deleted by code)
// aiCreditPurchases/{provider}:{sha256(extId)}    { account, provider, productId, orderId, credits, finalized, createdAt, finalizedAt }
// aiCreditOrders/{provider}:{secondaryId}         { purchaseKey, account }   (Play orderId / Stripe payment intent)
// aiCreditStarterIps/{sha256(salt+address)}       { claims: [ms…] }          (starter grants per address, rolling window)
// aiCreditStarterBudget/{YYYY-MM-DD}/shards/{0..9} { count }                 (global daily starter budget, sharded)
// aiCreditSync/{name}                             { lastRunAt, checkpoint }  (e.g. play-voided:<package>)
// aiCreditConfig/web                              { enabled }                (the web credits switch)
// aiCreditPromos/{CODE}                           PromoCode { credits, maxRedemptions, redemptions, expiresAt, active, ... }
// aiCreditPromos/{CODE}/redemptions/{walletKey}   { account, credits, at, app }  (one per wallet)
// aiCreditLinkCodes/{sha256(code)}               { account, expiresAt, createdAt, usedAt? } (web linking, 10 min)
// aiCreditPromos/{GIFT-CODE}                      gift codes: PromoCode + { giftBuyer, giftPurchaseKey, giftSession } (maxRedemptions 1)
// aiCreditBackupCodes/{sha256(code)}             { account, createdAt }  (web wallet backup code; account.backupCodeHash = current)
//
// Only the server touches these (no client SDK, no security-rule access needed). The package is
// imported lazily so web-only traffic and apps without Firestore never load it.
import type { DocumentReference, Firestore, Transaction } from '@google-cloud/firestore';
import { COLLECTIONS, MAX_LIVE_HOLDS, WEB_SWITCH_DOC } from './config.ts';
import { giftClawEntry, giftClawStep, giftRecordOf, giftVoidStep, hasPromoLimit, liveClaims, liveHeld, promoProblem, reversalStep } from './store.ts';
import type { AccountMeta, AccountState, ChargeInput, CreditPurchaseInput, CreditStore, GiftInput, GiftRecord, GiftVoidResult, LedgerEntry, MergeResult, PromoCode, PromoResult, PurchaseRecord, StarterOutcome, StarterRule, StarterState } from './store.ts';

type Holds = Record<string, { credits: number; expiresAt: number }>;
interface AccountDoc {
  kind: string;
  app: string;
  id: string;
  balance: number;
  holds: Holds;
  totals: { granted: number; purchased: number; spent: number; ownerSpent?: number };
  createdAt: string;
  updatedAt: string;
  /** Owner wallet: AI logged, never deducted (set by the owner code or scripts/credits-admin.mjs). */
  owner?: boolean;
  /** Linked into another web wallet (balance 0); late purchases and refunds follow it. */
  mergedInto?: string;
  /** When the starter grant was made (accounts from before 2026-11-24 got it at creation without this field). */
  starterGrantedAt?: string;
  /** Starter not granted yet: 'pending' | 'paused' | 'address_limit' (see AccountState.starterState). */
  starterState?: StarterState;
  /** sha256 of the wallet's current backup code (aiCreditBackupCodes doc id). */
  backupCodeHash?: string;
}

export interface FirestoreStoreOptions {
  /** Default: GOOGLE_CLOUD_PROJECT, else public-mohit-260610. */
  projectId?: string;
  databaseId?: string;
  /** Pass an existing client (tests). */
  firestore?: Firestore;
}

export class FirestoreCreditStore implements CreditStore {
  private dbPromise: Promise<Firestore> | null = null;
  private readonly opts: FirestoreStoreOptions;

  constructor(opts: FirestoreStoreOptions = {}) {
    this.opts = opts;
  }

  private db(): Promise<Firestore> {
    if (this.opts.firestore) return Promise.resolve(this.opts.firestore);
    if (!this.dbPromise) {
      this.dbPromise = import('@google-cloud/firestore').then(({ Firestore: F }) => {
        const settings: ConstructorParameters<typeof F>[0] = {
          projectId: this.opts.projectId || process.env.GOOGLE_CLOUD_PROJECT || 'public-mohit-260610',
          // REST: faster cold start on Cloud Run than gRPC. The emulator needs gRPC (REST mode still asks ADC for a token).
          preferRest: !process.env.FIRESTORE_EMULATOR_HOST,
          ignoreUndefinedProperties: true,
        };
        if (this.opts.databaseId) settings.databaseId = this.opts.databaseId;
        return new F(settings);
      });
    }
    return this.dbPromise;
  }

  private async refs(key: string) {
    const db = await this.db();
    const account = db.collection(COLLECTIONS.accounts).doc(key);
    return { db, account, ledger: () => account.collection('ledger').doc() };
  }

  private static fresh(meta: AccountMeta, starter: number, now: Date): AccountDoc {
    const at = now.toISOString();
    const doc: AccountDoc = { kind: meta.kind, app: meta.app, id: meta.id, balance: starter, holds: {}, totals: { granted: starter, purchased: 0, spent: 0 }, createdAt: at, updatedAt: at };
    if (starter <= 0) doc.starterState = 'pending'; // written with the account: the starter comes on its first action
    return doc;
  }

  /** Read-or-create inside a transaction. Writes the starter grant when creating. */
  private static async load(
    tx: Transaction,
    ref: DocumentReference,
    meta: AccountMeta,
    starter: number,
    now: Date,
  ): Promise<{ doc: AccountDoc; created: boolean }> {
    const snap = await tx.get(ref);
    if (snap.exists) return { doc: snap.data() as AccountDoc, created: false };
    return { doc: FirestoreCreditStore.fresh(meta, starter, now), created: true };
  }

  private static writeCreated(tx: Transaction, ref: DocumentReference, newLedger: () => DocumentReference, doc: AccountDoc, starter: number, now: Date) {
    tx.create(ref, starter > 0 ? { ...doc, starterGrantedAt: now.toISOString() } : doc);
    if (starter > 0) {
      const e: LedgerEntry = { type: 'grant', credits: starter, balanceAfter: starter, at: now.toISOString(), reason: 'starter' };
      tx.create(newLedger(), e);
    }
  }

  private static live(holds: Holds | undefined, nowMs: number): Holds {
    const out: Holds = {};
    for (const [id, h] of Object.entries(holds ?? {})) if (h && h.expiresAt > nowMs) out[id] = h;
    return out;
  }

  private static stateOf(doc: AccountDoc, created: boolean, now: Date): AccountState {
    const holds = FirestoreCreditStore.live(doc.holds, now.getTime());
    return {
      balance: doc.balance,
      available: doc.balance - liveHeld(Object.values(holds), now.getTime()),
      created,
      owner: doc.owner === true,
      ...((doc.totals?.purchased ?? 0) > 0 ? { paid: true } : {}),
      ...(doc.starterState && !doc.starterGrantedAt ? { starterState: doc.starterState } : {}),
      ...(doc.backupCodeHash ? { backup: true } : {}),
    };
  }

  async ensure(key: string, meta: AccountMeta, starter: number, now: Date): Promise<AccountState> {
    const { db, account, ledger } = await this.refs(key);
    return db.runTransaction(async (tx) => {
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, starter, now);
      if (created) FirestoreCreditStore.writeCreated(tx, account, ledger, doc, starter, now);
      return FirestoreCreditStore.stateOf(doc, created, now);
    });
  }

  async getAccount(key: string, now: Date): Promise<AccountState | null> {
    const { account } = await this.refs(key);
    const snap = await account.get();
    return snap.exists ? FirestoreCreditStore.stateOf(snap.data() as AccountDoc, false, now) : null;
  }

  async claimStarterGrant(key: string, meta: AccountMeta, credits: number, rule: StarterRule, now: Date): Promise<{ outcome: StarterOutcome; balance: number }> {
    const { db, account, ledger } = await this.refs(key);
    const ipRef = db.collection(COLLECTIONS.starterIps).doc(rule.addressKey);
    const shards = db.collection(COLLECTIONS.starterBudget).doc(rule.day).collection('shards');
    const n = Math.max(1, Math.floor(rule.shards));
    const per = Math.ceil(rule.dailyCap / n);
    const { FieldValue } = await import('@google-cloud/firestore');
    return db.runTransaction(async (tx) => {
      // Every read first (account, address, shards until one has room), then the writes.
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, 0, now);
      if (doc.starterGrantedAt || (doc.starterState !== 'pending' && doc.starterState !== 'paused')) return { outcome: 'already' as const, balance: doc.balance };
      const at = now.toISOString();
      const settle = (state: StarterState) => {
        if (created) tx.create(account, { ...doc, starterState: state });
        else if (doc.starterState !== state) tx.update(account, { starterState: state, updatedAt: at });
      };
      const t = now.getTime();
      const ipSnap = await tx.get(ipRef);
      const claims = liveClaims(ipSnap.exists ? ipSnap.data() : null, rule.windowMs, t);
      if (claims.length >= rule.perAddress) {
        settle('address_limit');
        return { outcome: 'address_limit' as const, balance: doc.balance };
      }
      let shardRef: DocumentReference | null = null;
      let shardCount = 0;
      const start = Math.floor(Math.random() * n);
      for (let k = 0; per > 0 && k < n && !shardRef; k++) {
        const ref = shards.doc(String((start + k) % n));
        const snap = await tx.get(ref);
        const count = snap.exists ? Number((snap.data() as { count?: number }).count) || 0 : 0;
        if (count < per) {
          shardRef = ref;
          shardCount = count;
        }
      }
      if (!shardRef) {
        settle('paused');
        return { outcome: 'paused' as const, balance: doc.balance };
      }
      const balance = doc.balance + credits;
      if (created) {
        const { starterState: _s, ...rest } = doc;
        tx.create(account, { ...rest, balance, totals: { ...doc.totals, granted: credits }, starterGrantedAt: at });
      } else tx.update(account, { balance, 'totals.granted': (doc.totals?.granted ?? 0) + credits, starterGrantedAt: at, starterState: FieldValue.delete(), updatedAt: at });
      tx.set(ipRef, { claims: [...claims, t], updatedAt: at });
      tx.set(shardRef, { count: shardCount + 1, updatedAt: at });
      const e: LedgerEntry = { type: 'grant', credits, balanceAfter: balance, at, reason: 'starter' };
      tx.create(ledger(), e);
      return { outcome: 'granted' as const, balance };
    });
  }

  async claimStarterBudget(day: string, cap: number, shards: number, now: Date) {
    const db = await this.db();
    const n = Math.max(1, Math.floor(shards));
    const per = Math.ceil(cap / n);
    if (per <= 0) return false;
    const col = db.collection(COLLECTIONS.starterBudget).doc(day).collection('shards');
    // Random start, then the next shards in turn: each transaction touches one small doc.
    const start = Math.floor(Math.random() * n);
    for (let k = 0; k < n; k++) {
      const ref = col.doc(String((start + k) % n));
      const ok = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const count = snap.exists ? Number((snap.data() as { count?: number }).count) || 0 : 0;
        if (count >= per) return false;
        tx.set(ref, { count: count + 1, updatedAt: now.toISOString() });
        return true;
      });
      if (ok) return true;
    }
    return false;
  }

  async starterBudgetUsed(day: string) {
    const db = await this.db();
    const snap = await db.collection(COLLECTIONS.starterBudget).doc(day).collection('shards').get();
    return snap.docs.reduce((s, d) => s + (Number((d.data() as { count?: number }).count) || 0), 0);
  }

  async claimSyncRun(name: string, minIntervalMs: number, now: Date) {
    const db = await this.db();
    const ref = db.collection(COLLECTIONS.sync).doc(name);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists ? (snap.data() as { nextRunAt?: number; lastRunAt?: number; checkpoint?: number | null }) : null;
      const checkpoint = typeof cur?.checkpoint === 'number' ? cur.checkpoint : null;
      const next = cur ? (cur.nextRunAt ?? (cur.lastRunAt ?? 0) + minIntervalMs) : 0;
      if (next > now.getTime()) return { ok: false, checkpoint };
      tx.set(ref, { lastRunAt: now.getTime(), nextRunAt: now.getTime() + minIntervalMs, checkpoint }, { merge: true });
      return { ok: true, checkpoint };
    });
  }

  async deferSyncRun(name: string, at: Date) {
    const db = await this.db();
    await db.collection(COLLECTIONS.sync).doc(name).set({ nextRunAt: at.getTime() }, { merge: true });
  }

  async reversePurchaseOnce(find: { purchaseKey?: string; secondaryKey?: string }, reversalId: string, credits: number, reason: string, now: Date) {
    const db = await this.db();
    let purchaseKey = find.purchaseKey;
    if (!purchaseKey && find.secondaryKey) {
      const s = await db.collection(COLLECTIONS.externalIds).doc(find.secondaryKey).get();
      purchaseKey = (s.data() as { purchaseKey?: string } | undefined)?.purchaseKey;
    }
    if (!purchaseKey) return null;
    const purchaseRef = db.collection(COLLECTIONS.purchases).doc(purchaseKey);
    return db.runTransaction(async (tx) => {
      const pSnap = await tx.get(purchaseRef);
      if (!pSnap.exists) return null;
      const rec = pSnap.data() as PurchaseRecord;
      const found = await FirestoreCreditStore.followMerges(tx, db, rec.account);
      if (!found) return null;
      const { ref: accRef, doc } = found;
      if (rec.reversals?.[reversalId] !== undefined) return { reversed: 0, balance: doc.balance, account: accRef.id };
      const delta = Math.max(0, Math.min(Math.floor(credits), rec.credits - (rec.reversedCredits ?? 0)));
      const at = now.toISOString();
      tx.update(purchaseRef, { [`reversals.${reversalId}`]: delta, ...(delta > 0 ? { reversedCredits: (rec.reversedCredits ?? 0) + delta, reversedAt: at } : {}) });
      if (delta <= 0) return { reversed: 0, balance: doc.balance, account: accRef.id };
      const balance = doc.balance - delta;
      tx.update(accRef, { balance, updatedAt: at });
      const e: LedgerEntry = { type: 'reversal', credits: -delta, balanceAfter: balance, at, reason, productId: rec.productId, provider: rec.provider };
      if (rec.orderId) e.orderId = rec.orderId;
      tx.create(accRef.collection('ledger').doc(), e);
      return { reversed: delta, balance, account: accRef.id };
    });
  }

  /** The account a purchase's wallet points to now (follows mergedInto a few hops), read inside a transaction. */
  private static async followMerges(tx: Transaction, db: Firestore, key: string): Promise<{ ref: DocumentReference; doc: AccountDoc } | null> {
    let ref = db.collection(COLLECTIONS.accounts).doc(key);
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    let doc = snap.data() as AccountDoc;
    for (let i = 0; i < 5 && doc.mergedInto; i++) {
      const nextRef = db.collection(COLLECTIONS.accounts).doc(doc.mergedInto);
      const next = await tx.get(nextRef);
      if (!next.exists) break;
      ref = nextRef;
      doc = next.data() as AccountDoc;
    }
    return { ref, doc };
  }

  async saveSyncCheckpoint(name: string, checkpoint: number, now: Date) {
    const db = await this.db();
    await db.collection(COLLECTIONS.sync).doc(name).set({ checkpoint, savedAt: now.toISOString() }, { merge: true });
  }

  async reserve(key: string, meta: AccountMeta, starter: number, holdId: string, credits: number, ttlMs: number, now: Date) {
    const { db, account, ledger } = await this.refs(key);
    return db.runTransaction(async (tx) => {
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, starter, now);
      const holds = FirestoreCreditStore.live(doc.holds, now.getTime());
      const available = doc.balance - liveHeld(Object.values(holds), now.getTime());
      if (doc.owner === true) return { balance: doc.balance, available, created, ok: true, owner: true };
      const need = Math.max(1, credits);
      // Too many running at once (see MAX_LIVE_HOLDS): busy, nothing held. A new account has none, so it is written.
      const busy = Object.keys(holds).length >= MAX_LIVE_HOLDS;
      const ok = !busy && available >= need;
      if (ok) holds[holdId] = { credits: need, expiresAt: now.getTime() + ttlMs };
      if (created) FirestoreCreditStore.writeCreated(tx, account, ledger, { ...doc, holds }, starter, now);
      else if (ok) tx.update(account, { holds, updatedAt: now.toISOString() });
      return { balance: doc.balance, available: ok ? available - need : available, created, ok, owner: false, ...(busy ? { busy: true } : {}) };
    });
  }

  async settle(key: string, holdId: string, charge: ChargeInput, now: Date) {
    const refs = await this.refs(key);
    const db = refs.db;
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(refs.account);
      if (!snap.exists) throw new Error('settle on missing account');
      let account = refs.account;
      let ledger = refs.ledger;
      let doc = snap.data() as AccountDoc;
      // The wallet joined another one (link / backup code) while this action ran: its Sparks, the held part
      // included, moved there and its holds were dropped, so the charge goes to the wallet it joined. Charging the
      // emptied wallet would make the action free (a burst of actions, then a merge, never paid).
      if (doc.mergedInto && !(doc.holds && holdId in doc.holds)) {
        const target = await FirestoreCreditStore.followMerges(tx, db, key);
        if (target && target.ref.id !== key) {
          account = target.ref;
          doc = target.doc;
          const ref = target.ref;
          ledger = () => ref.collection('ledger').doc();
        }
      }
      const holds = FirestoreCreditStore.live(doc.holds, now.getTime());
      delete holds[holdId];
      // Never below zero: when the real cost tops the hold, the part the balance can't cover is on us.
      const credits = charge.owner ? charge.credits : Math.min(charge.credits, Math.max(0, doc.balance));
      const balance = charge.owner ? doc.balance : doc.balance - credits;
      tx.update(
        account,
        charge.owner
          ? { holds, 'totals.ownerSpent': (doc.totals?.ownerSpent ?? 0) + charge.credits, updatedAt: now.toISOString() }
          : { balance, holds, 'totals.spent': (doc.totals?.spent ?? 0) + credits, updatedAt: now.toISOString() },
      );
      const e: LedgerEntry = {
        type: 'charge',
        credits: -credits,
        balanceAfter: balance,
        at: now.toISOString(),
        action: charge.action,
        costUsd: charge.costUsd,
        calls: charge.calls ?? [],
      };
      if (charge.owner) e.notDeducted = true;
      tx.create(ledger(), e);
      return { balance, charged: charge.owner ? 0 : credits };
    });
  }

  async release(key: string, holdId: string) {
    const { db, account } = await this.refs(key);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(account);
      if (!snap.exists) return { balance: 0 };
      const doc = snap.data() as AccountDoc;
      if (doc.holds && holdId in doc.holds) {
        const holds = { ...doc.holds };
        delete holds[holdId];
        tx.update(account, { holds });
      }
      return { balance: doc.balance };
    });
  }

  async creditPurchase(p: CreditPurchaseInput, now: Date) {
    const { db, account, ledger } = await this.refs(p.key);
    const purchaseRef = db.collection(COLLECTIONS.purchases).doc(p.purchaseKey);
    const secondaryRefs = p.secondaryKeys.map((k) => db.collection(COLLECTIONS.externalIds).doc(k));
    return db.runTransaction(async (tx) => {
      // Firestore transactions: every read before any write.
      const prior = await tx.get(purchaseRef);
      const priorSecondary = (await Promise.all(secondaryRefs.map((r) => tx.get(r)))).find((d) => d.exists);
      if (prior.exists || priorSecondary) {
        const rec = prior.exists ? (prior.data() as PurchaseRecord) : null;
        const accKey = rec?.account ?? (priorSecondary?.data() as { account?: string } | undefined)?.account ?? p.key;
        const accSnap = await tx.get(db.collection(COLLECTIONS.accounts).doc(accKey));
        return { balance: (accSnap.data() as AccountDoc | undefined)?.balance ?? 0, duplicate: true, finalized: rec?.finalized ?? true, account: accKey };
      }
      const { doc, created } = await FirestoreCreditStore.load(tx, account, p.meta, p.starter, now);
      const balance = doc.balance + p.credits;
      const at = now.toISOString();
      // One write per document: a new account is created with the purchase already added.
      if (created) FirestoreCreditStore.writeCreated(tx, account, ledger, { ...doc, balance, totals: { ...doc.totals, purchased: p.credits } }, p.starter, now);
      else tx.update(account, { balance, 'totals.purchased': (doc.totals?.purchased ?? 0) + p.credits, updatedAt: at });
      const e: LedgerEntry = { type: 'purchase', credits: p.credits, balanceAfter: balance, at, productId: p.productId, provider: p.provider };
      if (p.orderId) e.orderId = p.orderId;
      if (p.purchaseType !== undefined) e.purchaseType = p.purchaseType;
      if (p.tip) e.tip = true;
      tx.create(ledger(), e);
      const rec: PurchaseRecord = {
        account: p.key,
        provider: p.provider,
        productId: p.productId,
        orderId: p.orderId,
        credits: p.credits,
        finalized: p.finalized,
        createdAt: at,
        ...(p.tip ? { tip: true } : {}),
      };
      tx.create(purchaseRef, rec);
      for (const r of secondaryRefs) tx.create(r, { purchaseKey: p.purchaseKey, account: p.key });
      return { balance, duplicate: false, finalized: p.finalized, account: p.key };
    });
  }

  async getPurchase(purchaseKey: string): Promise<PurchaseRecord | null> {
    const db = await this.db();
    const snap = await db.collection(COLLECTIONS.purchases).doc(purchaseKey).get();
    return snap.exists ? (snap.data() as PurchaseRecord) : null;
  }

  async markFinalized(purchaseKey: string, now: Date): Promise<void> {
    const db = await this.db();
    await db.collection(COLLECTIONS.purchases).doc(purchaseKey).update({ finalized: true, finalizedAt: now.toISOString() });
  }

  async grant(key: string, meta: AccountMeta, credits: number, reason: string, now: Date) {
    const { db, account, ledger } = await this.refs(key);
    return db.runTransaction(async (tx) => {
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, 0, now);
      const balance = doc.balance + credits;
      const at = now.toISOString();
      if (created) tx.create(account, { ...doc, balance, totals: { ...doc.totals, granted: credits } });
      else tx.update(account, { balance, 'totals.granted': (doc.totals?.granted ?? 0) + credits, updatedAt: at });
      const e: LedgerEntry = { type: 'grant', credits, balanceAfter: balance, at, reason };
      tx.create(ledger(), e);
      return { balance };
    });
  }

  async claimStarter(addressKey: string, limit: number, windowMs: number, now: Date, dryRun = false) {
    const db = await this.db();
    const ref = db.collection(COLLECTIONS.starterIps).doc(addressKey);
    const t = now.getTime();
    if (dryRun) {
      const snap = await ref.get();
      return liveClaims(snap.exists ? snap.data() : null, windowMs, t).length < limit;
    }
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const claims = liveClaims(snap.exists ? snap.data() : null, windowMs, t);
      if (claims.length >= limit) return false;
      tx.set(ref, { claims: [...claims, t], updatedAt: now.toISOString() });
      return true;
    });
  }

  async reversePurchase(find: { purchaseKey?: string; secondaryKey?: string }, fraction: number, reason: string, now: Date) {
    const db = await this.db();
    let purchaseKey = find.purchaseKey;
    if (!purchaseKey && find.secondaryKey) {
      const s = await db.collection(COLLECTIONS.externalIds).doc(find.secondaryKey).get();
      purchaseKey = (s.data() as { purchaseKey?: string } | undefined)?.purchaseKey;
    }
    if (!purchaseKey) return null;
    const purchaseRef = db.collection(COLLECTIONS.purchases).doc(purchaseKey);
    return db.runTransaction(async (tx) => {
      const pSnap = await tx.get(purchaseRef);
      if (!pSnap.exists) return null;
      const rec = pSnap.data() as PurchaseRecord;
      if (rec.giftCode) return null; // gifts credited nobody: voidGift handles them
      const accRef = db.collection(COLLECTIONS.accounts).doc(rec.account);
      const aSnap = await tx.get(accRef);
      if (!aSnap.exists) return null;
      let accRefNow = accRef;
      let doc = aSnap.data() as AccountDoc;
      for (let i = 0; i < 5 && doc.mergedInto; i++) {
        const nextRef = db.collection(COLLECTIONS.accounts).doc(doc.mergedInto);
        const next = await tx.get(nextRef);
        if (!next.exists) break;
        accRefNow = nextRef;
        doc = next.data() as AccountDoc;
      }
      const step = reversalStep(rec, fraction, reason);
      const delta = step.target - (rec.reversedCredits ?? 0);
      const state = { refundFraction: step.refundFraction, disputed: step.disputed };
      const stateChanged = (rec.refundFraction ?? 0) !== step.refundFraction || (rec.disputed === true) !== step.disputed;
      // delta < 0 gives Sparks back (a dispute Mohit won restores what the dispute took, not what was refunded).
      if (delta === 0) {
        if (stateChanged) tx.update(purchaseRef, state);
        return { reversed: 0, balance: doc.balance, account: accRefNow.id };
      }
      const balance = doc.balance - delta;
      const at = now.toISOString();
      tx.update(accRefNow, { balance, updatedAt: at });
      tx.update(purchaseRef, { reversedCredits: step.target, reversedAt: at, ...state });
      const e: LedgerEntry = { type: 'reversal', credits: -delta, balanceAfter: balance, at, reason, productId: rec.productId, provider: rec.provider };
      if (rec.orderId) e.orderId = rec.orderId;
      tx.create(accRefNow.collection('ledger').doc(), e);
      return { reversed: delta, balance, account: accRefNow.id };
    });
  }

  async setOwner(key: string, meta: AccountMeta, owner: boolean, reason: string, now: Date) {
    const { db, account, ledger } = await this.refs(key);
    return db.runTransaction(async (tx) => {
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, 0, now);
      const at = now.toISOString();
      if (created) tx.create(account, { ...doc, owner });
      else tx.update(account, { owner, updatedAt: at });
      const e: LedgerEntry = { type: 'grant', credits: 0, balanceAfter: doc.balance, at, reason: (owner ? 'owner on: ' : 'owner off: ') + reason };
      tx.create(ledger(), e);
      return { balance: doc.balance, owner };
    });
  }

  async redeemPromo(code: string, key: string, meta: AccountMeta, starter: number, now: Date): Promise<PromoResult> {
    const { db, account, ledger } = await this.refs(key);
    const promoRef = db.collection(COLLECTIONS.promos).doc(code);
    const redemptionRef = promoRef.collection('redemptions').doc(key);
    return db.runTransaction(async (tx): Promise<PromoResult> => {
      const pSnap = await tx.get(promoRef);
      const rSnap = await tx.get(redemptionRef);
      const promo = pSnap.exists ? (pSnap.data() as PromoCode) : null;
      const problem = promoProblem(promo, rSnap.exists, now);
      if (problem || !promo) return { ok: false, error: problem ?? 'promo_unknown' };
      const { doc, created } = await FirestoreCreditStore.load(tx, account, meta, starter, now);
      const credits = Math.max(0, Math.floor(promo.credits));
      const balance = doc.balance + credits;
      const at = now.toISOString();
      if (created) {
        FirestoreCreditStore.writeCreated(tx, account, ledger, { ...doc, balance, totals: { ...doc.totals, granted: doc.totals.granted + credits } }, starter, now);
      } else tx.update(account, { balance, 'totals.granted': (doc.totals?.granted ?? 0) + credits, updatedAt: at });
      const e: LedgerEntry = { type: 'grant', credits, balanceAfter: balance, at, reason: `promo ${code}` };
      tx.create(ledger(), e);
      tx.create(redemptionRef, { account: key, credits, at, app: meta.app });
      // Codes without a limit keep no counter: no write to the shared promo doc, so a popular code can't get hot
      // (the redemptions subcollection still records each wallet once).
      // Gift codes also remember who redeemed them (a refund or chargeback takes the Sparks back from that wallet).
      if (hasPromoLimit(promo)) tx.update(promoRef, { redemptions: (promo.redemptions ?? 0) + 1, lastRedeemedAt: at, ...(promo.giftBuyer ? { giftRedeemer: key } : {}) });
      return { ok: true, code, credits, balance };
    });
  }

  async createLinkCode(codeHash: string, key: string, expiresAt: Date, now: Date): Promise<void> {
    const db = await this.db();
    await db.collection(COLLECTIONS.linkCodes).doc(codeHash).create({ account: key, expiresAt: expiresAt.getTime(), createdAt: now.toISOString() });
  }

  async takeLinkCode(codeHash: string, now: Date): Promise<string | null> {
    const db = await this.db();
    const ref = db.collection(COLLECTIONS.linkCodes).doc(codeHash);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const c = snap.exists ? (snap.data() as { account?: string; expiresAt?: number; usedAt?: string }) : null;
      if (!c?.account || c.usedAt || (c.expiresAt ?? 0) <= now.getTime()) return null;
      tx.update(ref, { usedAt: now.toISOString() });
      return c.account;
    });
  }

  async mergeAccounts(fromKey: string, toKey: string, reason: string, now: Date): Promise<MergeResult> {
    const db = await this.db();
    const fromRef = db.collection(COLLECTIONS.accounts).doc(fromKey);
    return db.runTransaction(async (tx) => {
      // The target joined another wallet since its code was made: merge into the wallet it joined (never into an
      // emptied one, whose Sparks nobody would see), and never into the joining wallet itself (a cycle).
      const found = await FirestoreCreditStore.followMerges(tx, db, toKey);
      if (!found) throw new Error('merge into a missing wallet');
      const toRef = found.ref;
      const to = found.doc;
      const intoKey = toRef.id;
      const fromSnap = fromKey === intoKey ? null : await tx.get(fromRef);
      const from = fromSnap?.exists ? (fromSnap.data() as AccountDoc) : null;
      if (!from || from.mergedInto) return { balance: to.balance, moved: 0, owner: to.owner === true };
      const moved = from.balance;
      const balance = to.balance + moved;
      const owner = to.owner === true || from.owner === true;
      const at = now.toISOString();
      tx.update(toRef, { balance, owner, 'totals.merged': ((to.totals as { merged?: number } | undefined)?.merged ?? 0) + moved, updatedAt: at });
      tx.update(fromRef, { balance: 0, holds: {}, mergedInto: intoKey, updatedAt: at });
      const inTo: LedgerEntry = { type: 'merge', credits: moved, balanceAfter: balance, at, reason: `linked ${reason}: from ${fromKey}` };
      const outFrom: LedgerEntry = { type: 'merge', credits: -moved, balanceAfter: 0, at, reason: `linked ${reason}: into ${intoKey}` };
      tx.create(toRef.collection('ledger').doc(), inTo);
      tx.create(fromRef.collection('ledger').doc(), outFrom);
      return { balance, moved, owner };
    });
  }

  async resolveAccount(key: string): Promise<string> {
    const db = await this.db();
    let k = key;
    for (let i = 0; i < 5; i++) {
      const snap = await db.collection(COLLECTIONS.accounts).doc(k).get();
      const next = snap.exists ? (snap.data() as AccountDoc).mergedInto : undefined;
      if (!next) break;
      k = next;
    }
    return k;
  }

  private async purchaseKeyOf(find: { purchaseKey?: string; secondaryKey?: string }): Promise<string | undefined> {
    if (find.purchaseKey) return find.purchaseKey;
    if (!find.secondaryKey) return undefined;
    const db = await this.db();
    const s = await db.collection(COLLECTIONS.externalIds).doc(find.secondaryKey).get();
    return (s.data() as { purchaseKey?: string } | undefined)?.purchaseKey;
  }

  async createGift(g: GiftInput, now: Date) {
    const db = await this.db();
    const purchaseRef = db.collection(COLLECTIONS.purchases).doc(g.purchaseKey);
    const secondaryRefs = g.secondaryKeys.map((k) => db.collection(COLLECTIONS.externalIds).doc(k));
    const promoRef = db.collection(COLLECTIONS.promos).doc(g.code);
    return db.runTransaction(async (tx) => {
      const prior = await tx.get(purchaseRef);
      const priorSecondary = (await Promise.all(secondaryRefs.map((r) => tx.get(r)))).find((d) => d.exists);
      let rec = prior.exists ? (prior.data() as PurchaseRecord) : null;
      if (!rec && priorSecondary) {
        const k = (priorSecondary.data() as { purchaseKey?: string }).purchaseKey;
        const s = k ? await tx.get(db.collection(COLLECTIONS.purchases).doc(k)) : null;
        rec = s?.exists ? (s.data() as PurchaseRecord) : null;
        if (!rec) throw new Error('createGift: secondary id already used');
      }
      if (rec) {
        if (!rec.giftCode) throw new Error('createGift: purchase already recorded as Sparks');
        const p = await tx.get(db.collection(COLLECTIONS.promos).doc(rec.giftCode));
        return { code: rec.giftCode, credits: rec.credits, expiresAt: (p.data() as PromoCode | undefined)?.expiresAt ?? '', buyer: rec.account, duplicate: true };
      }
      const at = now.toISOString();
      const promo: PromoCode = {
        code: g.code,
        credits: g.credits,
        maxRedemptions: 1,
        redemptions: 0,
        expiresAt: g.expiresAt,
        active: true,
        createdAt: at,
        note: 'gift',
        giftBuyer: g.buyerKey,
        giftPurchaseKey: g.purchaseKey,
        giftSession: g.sessionId,
      };
      tx.create(promoRef, promo); // fails on the (astronomically unlikely) clash: the caller's retry makes a new code
      const record: PurchaseRecord = {
        account: g.buyerKey,
        provider: g.provider,
        productId: g.productId,
        orderId: g.orderId,
        credits: g.credits,
        finalized: true,
        createdAt: at,
        giftCode: g.code,
        sessionId: g.sessionId,
      };
      tx.create(purchaseRef, record);
      for (const r of secondaryRefs) tx.create(r, { purchaseKey: g.purchaseKey, account: g.buyerKey });
      return { code: g.code, credits: g.credits, expiresAt: g.expiresAt, buyer: g.buyerKey, duplicate: false };
    });
  }

  async voidGift(find: { purchaseKey?: string; secondaryKey?: string }, reason: string, now: Date, restore = false, fraction = 1): Promise<GiftVoidResult | null> {
    const purchaseKey = await this.purchaseKeyOf(find);
    if (!purchaseKey) return null;
    const db = await this.db();
    const purchaseRef = db.collection(COLLECTIONS.purchases).doc(purchaseKey);
    return db.runTransaction(async (tx): Promise<GiftVoidResult | null> => {
      // Every read first (purchase, code, redeemer and the wallet it was merged into), then the writes.
      const pSnap = await tx.get(purchaseRef);
      const rec = pSnap.exists ? (pSnap.data() as PurchaseRecord) : null;
      if (!rec?.giftCode) return null;
      const promoRef = db.collection(COLLECTIONS.promos).doc(rec.giftCode);
      const promoSnap = await tx.get(promoRef);
      if (!promoSnap.exists) return null;
      const promo = promoSnap.data() as PromoCode;
      const step = giftVoidStep(rec, promo, reason, restore, now);
      let found: { ref: DocumentReference; doc: AccountDoc } | null = null;
      if ((promo.redemptions ?? 0) >= 1) {
        // Codes redeemed before giftRedeemer was recorded: the one redemption doc says who.
        let redeemer = promo.giftRedeemer;
        if (!redeemer) {
          const r = await tx.get(promoRef.collection('redemptions').limit(1));
          redeemer = r.empty ? undefined : (r.docs[0]!.data() as { account?: string }).account ?? r.docs[0]!.id;
        }
        if (redeemer) found = await FirestoreCreditStore.followMerges(tx, db, redeemer);
      }
      if (step.promo) tx.update(promoRef, step.promo);
      const base: GiftVoidResult = { outcome: step.outcome, code: rec.giftCode };
      if (!found) {
        if (step.purchase) tx.update(purchaseRef, step.purchase);
        return base;
      }
      const c = giftClawStep(rec, fraction, reason, found.doc.balance);
      tx.update(purchaseRef, { ...(step.purchase ?? {}), reversedCredits: c.target, clawedCredits: c.clawed, refundFraction: c.refundFraction, disputed: c.disputed });
      const result: GiftVoidResult = { outcome: restore ? (c.change > 0 ? 'restored' : 'unchanged') : 'used', code: rec.giftCode, reversed: c.change ? -c.change : 0, account: found.ref.id, balance: found.doc.balance };
      if (!c.write) return result;
      const balance = found.doc.balance + c.change;
      if (c.change !== 0) tx.update(found.ref, { balance, updatedAt: now.toISOString() });
      tx.create(found.ref.collection('ledger').doc(), giftClawEntry(rec, c, reason, balance, now));
      return { ...result, balance, ...(c.shortfall ? { shortfall: c.shortfall } : {}) };
    });
  }

  async listGifts(buyerKeys: string[], now: Date): Promise<GiftRecord[]> {
    const keys = [...new Set(buyerKeys)].slice(0, 10);
    if (!keys.length) return [];
    const db = await this.db();
    // Single-field equality / in: served by Firestore's automatic index (no composite index to deploy).
    // Sorted here (an orderBy would need a composite index): read up to 200 so "newest first, 50" is right for any
    // buyer with fewer than 200 gifts (limit(50) before the sort could leave the newest out).
    const snap = await db.collection(COLLECTIONS.promos).where('giftBuyer', 'in', keys).limit(200).get();
    return snap.docs
      .map((d) => giftRecordOf(d.data() as PromoCode, now))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 50);
  }

  async setBackupCode(key: string, codeHash: string, now: Date): Promise<void> {
    const db = await this.db();
    const accRef = db.collection(COLLECTIONS.accounts).doc(key);
    const codes = db.collection(COLLECTIONS.backupCodes);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(accRef);
      if (!snap.exists) throw new Error('setBackupCode: no such wallet');
      const old = (snap.data() as AccountDoc).backupCodeHash;
      if (old) tx.delete(codes.doc(old));
      tx.create(codes.doc(codeHash), { account: key, createdAt: now.toISOString() });
      tx.update(accRef, { backupCodeHash: codeHash, backupCodeAt: now.toISOString(), updatedAt: now.toISOString() });
    });
  }

  async useBackupCode(codeHash: string, newHash: string, now: Date): Promise<string | null> {
    const db = await this.db();
    const codes = db.collection(COLLECTIONS.backupCodes);
    return db.runTransaction(async (tx) => {
      const cSnap = await tx.get(codes.doc(codeHash));
      const account = cSnap.exists ? (cSnap.data() as { account?: string }).account : undefined;
      if (!account) return null;
      const accRef = db.collection(COLLECTIONS.accounts).doc(account);
      const aSnap = await tx.get(accRef);
      if (!aSnap.exists || (aSnap.data() as AccountDoc).backupCodeHash !== codeHash) return null;
      const at = now.toISOString();
      tx.delete(codes.doc(codeHash));
      tx.create(codes.doc(newHash), { account, createdAt: at });
      tx.update(accRef, { backupCodeHash: newHash, backupCodeAt: at, backupRestoredAt: at, updatedAt: at });
      return account;
    });
  }

  async webEnabled(): Promise<boolean> {
    const db = await this.db();
    const snap = await db.collection(WEB_SWITCH_DOC.collection).doc(WEB_SWITCH_DOC.id).get();
    return snap.exists && (snap.data() as { enabled?: unknown }).enabled === true;
  }
}
