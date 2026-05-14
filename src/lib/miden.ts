/**
 * Wrapper around `@miden-sdk/miden-sdk` MidenClient.
 *
 * - Single global client lazily initialized on first access
 * - Always points at Miden testnet (rpcUrl: "testnet")
 * - Pkey-driven, deterministic account derivation via `deriveSeed(pkey, label)`
 * - Public wallets (storage: "public") so state is recoverable after store clear
 *
 * Why a singleton?  The SDK boots a Web Worker + WASM module per `MidenClient`
 * instance, so creating more than one wastes ~30MB and slows the page noticeably.
 * One client per tab is enough for everything the bot needs.
 */
import {
  MidenClient,
  AccountType,
  StorageMode,
  NoteVisibility,
  type Account,
  type AccountHeader,
  type ClientOptions,
} from "@miden-sdk/miden-sdk";
import { deriveSeed, randomSeed } from "./keys";
import { log } from "./logger";

const STORE_NAME = "miden-testnet-app";

let clientPromise: Promise<MidenClient> | null = null;

/**
 * Public testnet entrypoints. Sourced from docs.miden.xyz; the SDK already
 * defaults to these when `rpcUrl: "testnet"` is passed, but we declare them
 * here for visibility / fallback display in the UI.
 */
export const TESTNET = {
  rpcUrl: "https://rpc.testnet.miden.io",
  noteTransportUrl: "https://transport.miden.io",
  faucetWeb: "https://faucet.testnet.miden.io",
  explorer: "https://midenscan.com",
} as const;

export async function getClient(): Promise<MidenClient> {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    log.info("client", "Initializing Miden client (testnet)…");
    await MidenClient.ready();
    const options: ClientOptions = {
      rpcUrl: "testnet",
      noteTransportUrl: "testnet",
      proverUrl: "local",
      storeName: STORE_NAME,
      // autoSync racing against our explicit `client.sync` calls produces
      // "Sync lock acquisition timed out" deadlocks in the worker. We drive
      // sync manually from `ClientContext` (every 30s) instead.
      autoSync: false,
      useWorker: true,
    };
    const c = await MidenClient.createTestnet(options);
    log.success("client", "Miden client ready");
    return c;
  })();
  return clientPromise;
}

/** Forcefully reset the client (used when the user wipes local state). */
export async function resetClient(): Promise<void> {
  if (clientPromise) {
    try {
      const c = await clientPromise;
      c.terminate();
    } catch {
      /* ignore */
    }
    clientPromise = null;
  }
}

/**
 * Wipe all client-side state: IndexedDB store, in-memory client, and any
 * other persistent caches. Used when stale IndexedDB rows are causing the
 * SDK to throw ConstraintErrors after a previous session left auth keys
 * behind. The page should be reloaded after this call to rebuild fresh
 * Web Worker state.
 */
export async function wipeLocalStore(): Promise<void> {
  await resetClient();
  const dbs = await indexedDB.databases();
  await Promise.all(
    dbs.map(
      (db) =>
        new Promise<void>((resolve) => {
          if (!db.name) return resolve();
          const req = indexedDB.deleteDatabase(db.name);
          req.onsuccess = () => resolve();
          req.onerror = () => resolve();
          req.onblocked = () => resolve();
        }),
    ),
  );
  log.info("client", "Local store wiped (IndexedDB + WASM worker)");
}

export interface NamedAccount {
  account: Account;
  label: string;
  idHex: string;
}

/**
 * Get-or-create a deterministic wallet account for a given (pkey, label).
 *
 * Three layers, in order:
 *   1. Try `import({seed})` — fetches the public account from the network if
 *      it has been published in any prior tx. Idempotent.
 *   2. If import fails because the network hasn't seen the account yet, try
 *      `create({seed})` to insert a brand-new public mutable wallet.
 *   3. If create fails because the account is *already in the local store*
 *      (e.g. user reconnected after a previous session), recover the existing
 *      Account via `getOrImport(id)` — the SDK exposes the conflicting id in
 *      the error message.
 */
export async function getOrCreateAccount(
  pkey: string,
  label: string,
): Promise<NamedAccount> {
  const client = await getClient();
  const seed = await deriveSeed(pkey, label);

  let account: Account;
  try {
    account = await client.accounts.import({
      seed,
      type: AccountType.RegularAccountUpdatableCode,
    });
    log.info("account", `Imported account [${label}]`, { id: account.id().toString() });
  } catch (importErr) {
    log.debug("account", `Import failed, creating fresh: ${(importErr as Error).message}`);
    try {
      account = await client.accounts.create({
        seed,
        storage: StorageMode.Public,
        type: AccountType.RegularAccountUpdatableCode,
      });
      log.success("account", `Created account [${label}]`, { id: account.id().toString() });
    } catch (createErr) {
      const msg = (createErr as Error).message || "";
      const idMatch = /0x[0-9a-fA-F]+/.exec(msg);
      if (/already being tracked/i.test(msg) && idMatch) {
        const existingId = idMatch[0];
        log.debug("account", `Account ${existingId} already in local store; reusing`);
        account = await client.accounts.getOrImport(existingId);
        log.info("account", `Reused existing account [${label}]`, { id: account.id().toString() });
      } else {
        throw createErr;
      }
    }
  }

  return {
    account,
    label,
    idHex: account.id().toString(),
  };
}

/** Generate a new wallet with a random seed (for one-off accounts not tied to pkey). */
export async function createRandomAccount(label: string): Promise<NamedAccount> {
  const client = await getClient();
  const account = await client.accounts.create({
    seed: randomSeed(),
    storage: StorageMode.Public,
    type: AccountType.RegularAccountUpdatableCode,
  });
  log.success("account", `Generated random account [${label}]`, {
    id: account.id().toString(),
  });
  return { account, label, idHex: account.id().toString() };
}

export async function listAccounts(): Promise<AccountHeader[]> {
  const client = await getClient();
  return client.accounts.list();
}

export async function syncState(): Promise<{ blockNum: number }> {
  const client = await getClient();
  const summary = await client.sync({ timeout: 30_000 });
  return { blockNum: summary.blockNum() };
}

export async function getBalance(
  accountId: string,
  faucetId: string,
): Promise<bigint> {
  const client = await getClient();
  return client.accounts.getBalance(accountId, faucetId);
}

export async function getDetails(accountId: string) {
  const client = await getClient();
  return client.accounts.getDetails(accountId);
}

export interface SendArgs {
  from: string;
  to: string;
  token: string;
  amount: bigint;
  visibility?: "public" | "private";
}

export async function sendTokens(args: SendArgs): Promise<string> {
  const client = await getClient();
  const res = await client.transactions.send({
    account: args.from,
    to: args.to,
    token: args.token,
    amount: args.amount,
    type: args.visibility === "private" ? NoteVisibility.Private : NoteVisibility.Public,
  });
  const txId = res.txId.toString();
  log.success("tx", `Sent ${args.amount} → ${args.to.slice(0, 12)}…`, { txId });
  return txId;
}

export async function consumeAllNotes(account: string, maxNotes = 10): Promise<number> {
  const client = await getClient();
  const res = await client.transactions.consumeAll({ account, maxNotes });
  if (res.consumed > 0) {
    log.success("tx", `Consumed ${res.consumed} note(s) (${res.remaining} pending)`);
  }
  return res.consumed;
}

/**
 * Make sure the SDK's local store has full data for `accountId` before we
 * try to use it in a transaction.
 *
 * Background — the bug this guards against:
 *   - Account A sends to Account B (P2ID).
 *   - The SDK adds the resulting note + a tiny header for B, but A's full
 *     account state has been re-fetched from the network and B's full state
 *     has *not* yet been pulled back in.
 *   - Next action picks B and tries to consume/send → the transaction is
 *     built, proved, and submitted, but the final
 *     `apply transaction result` step fails with
 *     `storage error: account data wasn't found for account id 0x…`.
 *   - This is recoverable: a forced `getOrImport(id)` re-fetches the
 *     account from the network and writes its full state back into the
 *     local store, after which subsequent actions succeed.
 *
 * Safe to call frequently — `getOrImport` is idempotent and cheap when the
 * account is already tracked.
 */
export async function ensureTracked(accountId: string): Promise<void> {
  const client = await getClient();
  try {
    await client.accounts.getOrImport(accountId);
  } catch (err) {
    log.debug(
      "account",
      `ensureTracked(${accountId.slice(0, 12)}…) skipped: ${(err as Error).message}`,
    );
  }
}

/**
 * Heuristic — does this error look like the transient "local store hasn't
 * caught up yet for this account" race described in `ensureTracked` above?
 * If so, callers should sync + ensureTracked + retry once.
 */
export function isAccountNotFoundError(err: unknown): boolean {
  const msg = (err as Error)?.message || "";
  return /account data wasn't found|account not found|account.*not.*tracked/i.test(msg);
}

/**
 * Heuristic — does this error mean "the network already accepted this exact
 * effect, so retrying is a no-op success"?
 *
 * Specifically: when the SDK's first submission of a `consume` (or any tx
 * whose nullifiers were committed to the chain) succeeds at submit-time
 * but the local `apply transaction result` step throws — see
 * `isAccountNotFoundError` for the exact race — our retry path re-proves
 * and re-submits the same effect, which the mempool then rejects with
 * `nullifiers already exist`. From the user's perspective the action
 * already happened (the notes ARE consumed on-chain), so we should treat
 * this on the retry path as success rather than a hard failure.
 */
export function isAlreadyAppliedError(err: unknown): boolean {
  const msg = (err as Error)?.message || "";
  return /nullifiers already exist|transaction conflicts with current mempool/i.test(msg);
}

export async function getConsumableNotes(account: string) {
  const client = await getClient();
  return client.notes.listAvailable({ account });
}

export async function listInputNotes() {
  const client = await getClient();
  return client.notes.list();
}

export async function listOutputNotes() {
  const client = await getClient();
  return client.notes.listSent();
}

export interface FaucetSpec {
  account: Account;
  idHex: string;
  symbol: string;
  decimals: number;
}

/**
 * Create a local fungible faucet account owned by the user. Useful for
 * "internal volume" loops where we don't want to hammer the public faucet's
 * rate limit. Token symbol/decimals are exposed in the SDK and visible on
 * MidenScan once the faucet emits any note.
 */
export async function createLocalFaucet(args: {
  symbol: string;
  decimals: number;
  maxSupply: bigint;
}): Promise<FaucetSpec> {
  const client = await getClient();
  const account = await client.accounts.create({
    type: AccountType.FungibleFaucet,
    symbol: args.symbol,
    decimals: args.decimals,
    maxSupply: args.maxSupply,
    storage: StorageMode.Public,
  });
  log.success("faucet", `Local faucet ${args.symbol} created`, { id: account.id().toString() });
  return {
    account,
    idHex: account.id().toString(),
    symbol: args.symbol,
    decimals: args.decimals,
  };
}

export async function mintFromFaucet(args: {
  faucet: string;
  to: string;
  amount: bigint;
  visibility?: "public" | "private";
}): Promise<string> {
  const client = await getClient();
  const res = await client.transactions.mint({
    account: args.faucet,
    to: args.to,
    amount: args.amount,
    type: args.visibility === "private" ? NoteVisibility.Private : NoteVisibility.Public,
  });
  return res.txId.toString();
}

export async function exportAccount(accountId: string): Promise<Uint8Array> {
  const client = await getClient();
  const file = await client.accounts.export(accountId);
  return file.serialize();
}

export async function listTransactions() {
  const client = await getClient();
  return client.transactions.list();
}

export function explorerAccountUrl(accountId: string): string {
  return `${TESTNET.explorer}/account/${accountId}`;
}

export function explorerTxUrl(txId: string): string {
  return `${TESTNET.explorer}/tx/${txId}`;
}

export function explorerNoteUrl(noteId: string): string {
  return `${TESTNET.explorer}/note/${noteId}`;
}
