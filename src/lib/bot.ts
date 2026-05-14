/**
 * Bot engine — the heart of automation.
 *
 * Design goals:
 *   1. Look like a real user, not a script — randomize everything that's
 *      "free to randomize" (intervals, amounts, action mix, sub-account choice).
 *   2. Be honest about limits — log what it does, link every tx to MidenScan
 *      so the user can audit it on their own.
 *   3. Stay safe — pkey never leaves the browser, all signing happens in the
 *      same MidenClient WASM worker that powers the rest of the app.
 *
 * The bot runs one action at a time on a single async loop. We do not
 * parallelize transactions because (a) each tx requires a local ZK proof
 * which burns one CPU core and (b) sequential traffic is more human-like
 * than bursts of parallel sends.
 */

import {
  consumeAllNotes,
  createLocalFaucet,
  ensureTracked,
  type FaucetSpec,
  getBalance,
  getOrCreateAccount,
  isAccountNotFoundError,
  isAlreadyAppliedError,
  mintFromFaucet,
  sendTokens,
  syncState,
  type NamedAccount,
} from "./miden";
import { log } from "./logger";
import {
  chance,
  formatDuration,
  isInQuietHours,
  logUniform,
  pick,
  randInt,
  sleep,
  weightedPick,
} from "./rng";
import { getLocal, setLocal } from "./storage";

export type BotAction =
  | "send"
  | "consume"
  | "mint"
  | "idle"
  | "skip";

export interface BotConfig {
  /** How many sub-accounts to rotate through. */
  numSubAccounts: number;
  /** Minimum delay between iterations (ms). */
  minIntervalMs: number;
  /** Maximum delay between iterations (ms). */
  maxIntervalMs: number;
  /** Hour [0-23] when quiet window starts. */
  quietFromHour: number;
  /** Hour [0-23] when quiet window ends. */
  quietToHour: number;
  /** Probability of skipping an iteration (0-1) to mimic human laziness. */
  skipProbability: number;
  /** Action weights — higher = more often. Order: send, consume, mint, idle. */
  weightSend: number;
  weightConsume: number;
  weightMint: number;
  weightIdle: number;
  /** Auto-create a local faucet if one doesn't already exist. */
  useLocalFaucet: boolean;
  /** Initial mint per sub-account when faucet is first created. */
  faucetSeedAmount: number;
  /** Min amount per P2ID transfer (in base units). */
  minTransferAmount: number;
  /** Max amount per P2ID transfer (in base units). */
  maxTransferAmount: number;
}

export const DEFAULT_CONFIG: BotConfig = {
  numSubAccounts: 3,
  minIntervalMs: 60_000,
  maxIntervalMs: 15 * 60_000,
  quietFromHour: 23,
  quietToHour: 6,
  skipProbability: 0.1,
  weightSend: 5,
  weightConsume: 4,
  weightMint: 1,
  weightIdle: 2,
  useLocalFaucet: true,
  faucetSeedAmount: 100_000,
  minTransferAmount: 1,
  maxTransferAmount: 100,
};

const CONFIG_KEY = "miden_bot_config";
const FAUCET_KEY = "miden_bot_faucet_id";

export function loadConfig(): BotConfig {
  return { ...DEFAULT_CONFIG, ...getLocal<Partial<BotConfig>>(CONFIG_KEY, {}) };
}

export function saveConfig(cfg: BotConfig): void {
  setLocal(CONFIG_KEY, cfg);
}

export interface BotStats {
  iterations: number;
  actions: Record<BotAction, number>;
  successes: number;
  failures: number;
  startedAt: number | null;
  lastActionAt: number | null;
  nextActionAt: number | null;
  state: "idle" | "running" | "sleeping" | "stopping";
}

export const INITIAL_STATS: BotStats = {
  iterations: 0,
  actions: { send: 0, consume: 0, mint: 0, idle: 0, skip: 0 },
  successes: 0,
  failures: 0,
  startedAt: null,
  lastActionAt: null,
  nextActionAt: null,
  state: "idle",
};

type StatsListener = (s: BotStats) => void;

class BotEngine {
  private abortController: AbortController | null = null;
  private stats: BotStats = { ...INITIAL_STATS };
  private listeners = new Set<StatsListener>();
  private subAccounts: NamedAccount[] = [];
  private faucet: FaucetSpec | null = null;

  isRunning(): boolean {
    return this.stats.state === "running" || this.stats.state === "sleeping";
  }

  subscribe(fn: StatsListener): () => void {
    this.listeners.add(fn);
    fn(this.stats);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = { ...this.stats, actions: { ...this.stats.actions } };
    for (const fn of this.listeners) fn(snap);
  }

  private setState(s: BotStats["state"]): void {
    this.stats.state = s;
    this.emit();
  }

  async start(pkey: string, cfg: BotConfig): Promise<void> {
    if (this.isRunning()) {
      log.warn("bot", "Already running; ignoring start request");
      return;
    }

    saveConfig(cfg);
    this.abortController = new AbortController();
    this.stats = { ...INITIAL_STATS, startedAt: Date.now(), state: "running" };
    this.emit();
    log.info("bot", "Starting up…", {
      subAccounts: cfg.numSubAccounts,
      intervalRange: `${formatDuration(cfg.minIntervalMs)}–${formatDuration(cfg.maxIntervalMs)}`,
      quiet: cfg.quietFromHour === cfg.quietToHour ? "off" : `${cfg.quietFromHour}-${cfg.quietToHour}`,
    });

    try {
      await this.prepareAccounts(pkey, cfg);
      if (cfg.useLocalFaucet) {
        await this.prepareLocalFaucet(cfg);
      }
      await this.loop(cfg);
    } catch (err) {
      const e = err as Error;
      if (e.name === "AbortError") {
        log.info("bot", "Stopped by user");
      } else {
        log.error("bot", `Bot crashed: ${e.message}`, { stack: e.stack });
      }
    } finally {
      this.setState("idle");
      this.abortController = null;
    }
  }

  stop(): void {
    if (!this.isRunning()) return;
    log.info("bot", "Stop requested…");
    this.setState("stopping");
    this.abortController?.abort();
  }

  private async prepareAccounts(pkey: string, cfg: BotConfig): Promise<void> {
    log.info("bot", `Preparing ${cfg.numSubAccounts} sub-account(s)…`);
    const subs: NamedAccount[] = [];
    for (let i = 0; i < cfg.numSubAccounts; i++) {
      const a = await getOrCreateAccount(pkey, `sub_${i}`);
      subs.push(a);
      this.checkAbort();
    }
    this.subAccounts = subs;
    log.success("bot", `Sub-accounts ready (${subs.length})`);
    await syncState().catch(() => undefined);
  }

  private async prepareLocalFaucet(cfg: BotConfig): Promise<void> {
    const saved = getLocal<string | null>(FAUCET_KEY, null);
    if (saved) {
      log.info("bot", "Reusing existing local faucet", { id: saved });
      // We can't reconstruct the FaucetSpec without the SDK Account object,
      // but for mint operations we only need the ID. Track a lightweight stub.
      this.faucet = { account: null as any, idHex: saved, symbol: "BOT", decimals: 6 };
    } else {
      log.info("bot", "Creating local faucet…");
      const f = await createLocalFaucet({
        symbol: "BOT",
        decimals: 6,
        maxSupply: 1_000_000_000n,
      });
      this.faucet = f;
      setLocal(FAUCET_KEY, f.idHex);
    }

    // Seed each sub-account with a small balance so the P2ID loop has
    // something to move around. Mint creates a P2ID note; the recipient
    // sub-account must then consume that note to actually credit the
    // balance. We sync + consume right after each mint so subsequent send
    // actions don't fail with "asset amount 0 would underflow".
    //
    // Performance note: each mint runs a local ZK proof which takes
    // roughly 60-120s. We log a `Minting seed…` line BEFORE the mint so
    // the UI doesn't appear to hang. We also skip the mint entirely if
    // the sub-account already has a positive balance from a previous
    // session — this makes reconnect cheap.
    const faucetId = this.faucet!.idHex;
    for (const sub of this.subAccounts) {
      this.checkAbort();
      try {
        const existing = await getBalance(sub.idHex, faucetId).catch(() => 0n);
        if (existing > 0n) {
          log.info(
            "bot",
            `${sub.label} already funded (${existing.toString()} BOT); skipping seed mint`,
          );
          continue;
        }
        // Drain any pending P2ID notes left over from a previous session
        // first — those would credit the balance without needing a fresh
        // mint, again making reconnects cheap.
        const drained = await consumeAllNotes(sub.idHex, 5).catch(() => 0);
        if (drained > 0) {
          log.success(
            "bot",
            `${sub.label} drained ${drained} pending seed note(s) from previous session`,
          );
          continue;
        }
        log.info(
          "bot",
          `Minting seed for ${sub.label}… (local ZK proof, ~1-2 min)`,
        );
        const txId = await mintFromFaucet({
          faucet: faucetId,
          to: sub.idHex,
          amount: BigInt(cfg.faucetSeedAmount),
        });
        log.success("bot", `Seeded ${sub.label} (+${cfg.faucetSeedAmount} BOT)`, { txId });
        await syncState().catch(() => undefined);
        try {
          const consumed = await consumeAllNotes(sub.idHex, 5);
          if (consumed > 0) {
            log.success("bot", `Credited ${sub.label} (${consumed} seed note(s) consumed)`);
          } else {
            log.debug("bot", `${sub.label} seed note not yet visible (will retry on first action)`);
          }
        } catch (err) {
          log.warn("bot", `Failed to credit ${sub.label}: ${(err as Error).message}`);
        }
      } catch (err) {
        log.warn("bot", `Failed to seed ${sub.label}: ${(err as Error).message}`);
      }
    }
  }

  private async loop(cfg: BotConfig): Promise<void> {
    while (this.isRunning()) {
      this.stats.iterations++;
      const now = new Date();

      // Quiet-hours check first — sleep for up to 30 minutes then re-check.
      if (cfg.quietFromHour !== cfg.quietToHour && isInQuietHours(now, cfg.quietFromHour, cfg.quietToHour)) {
        this.setState("sleeping");
        const naptime = randInt(10 * 60_000, 30 * 60_000);
        this.stats.nextActionAt = Date.now() + naptime;
        this.emit();
        log.info("bot", `In quiet hours; napping ${formatDuration(naptime)}`);
        await sleep(naptime, this.abortController!.signal);
        this.setState("running");
        continue;
      }

      // Random skip — pretend the user got distracted.
      if (chance(cfg.skipProbability)) {
        this.stats.actions.skip++;
        log.debug("bot", "Skipping iteration (random distraction)");
        await this.intermission(cfg);
        continue;
      }

      // Pick an action weighted by config.
      const action = weightedPick<BotAction>([
        ["send", cfg.weightSend],
        ["consume", cfg.weightConsume],
        ["mint", cfg.weightMint],
        ["idle", cfg.weightIdle],
      ]);

      // Variable pre-action delay (0.5–4s) to mimic mouse-to-button time.
      await sleep(randInt(500, 4000), this.abortController!.signal);

      this.stats.actions[action]++;
      this.stats.lastActionAt = Date.now();
      this.emit();

      try {
        await this.executeAction(action, cfg);
        this.stats.successes++;
      } catch (err) {
        this.stats.failures++;
        log.error("bot", `Action ${action} failed: ${(err as Error).message}`);
      }
      this.emit();

      await this.intermission(cfg);
    }
  }

  private async intermission(cfg: BotConfig): Promise<void> {
    const wait = logUniform(cfg.minIntervalMs, cfg.maxIntervalMs);
    this.stats.nextActionAt = Date.now() + wait;
    this.emit();
    log.debug("bot", `Next action in ${formatDuration(wait)}`);
    await sleep(wait, this.abortController!.signal);
  }

  /**
   * Run `fn()` once, and if it fails with the "account data wasn't found"
   * race described in `miden.ensureTracked`, sync + ensureTracked on all
   * involved accounts and retry once.
   *
   * If the retry itself fails with `isAlreadyAppliedError` (mempool says
   * "nullifiers already exist" / "transaction conflicts with current
   * mempool"), that's not a real failure — it means the ORIGINAL submit
   * already landed on the network and the only thing that went wrong was
   * the local apply step. We treat the retry as a tacit success and
   * return `tacitResult`.
   *
   * We do NOT retry indefinitely — if the second attempt fails with any
   * other error, the error is real and gets thrown up to the loop where
   * it's logged as a normal action failure.
   */
  private async withTrackingRetry<T>(
    involved: string[],
    fn: () => Promise<T>,
    actionTag: string,
    tacitResult?: T,
  ): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (!isAccountNotFoundError(err)) throw err;
      log.debug(
        "bot",
        `[${actionTag}] account-not-found race; re-syncing + re-tracking and retrying once`,
      );
      await syncState().catch(() => undefined);
      for (const id of involved) {
        await ensureTracked(id);
      }
      try {
        return await fn();
      } catch (retryErr) {
        if (isAlreadyAppliedError(retryErr) && tacitResult !== undefined) {
          log.debug(
            "bot",
            `[${actionTag}] retry tacitly succeeded (first submit already landed on network)`,
          );
          return tacitResult;
        }
        throw retryErr;
      }
    }
  }

  private async executeAction(action: BotAction, cfg: BotConfig): Promise<void> {
    if (this.subAccounts.length < 2) {
      log.warn("bot", "Need at least 2 sub-accounts; skipping");
      return;
    }
    switch (action) {
      case "send": {
        const from = pick(this.subAccounts);
        const remaining = this.subAccounts.filter((s) => s.idHex !== from.idHex);
        const to = pick(remaining);
        const tokenId = this.faucet?.idHex;
        if (!tokenId) {
          log.warn("bot", "No token id (faucet not ready); skipping send");
          return;
        }
        const amount = BigInt(randInt(cfg.minTransferAmount, cfg.maxTransferAmount));
        const visibility = chance(0.5) ? "public" : "private";
        const doSend = () =>
          sendTokens({
            from: from.idHex,
            to: to.idHex,
            token: tokenId,
            amount,
            visibility,
          });
        try {
          const txId = await this.withTrackingRetry(
            [from.idHex, to.idHex],
            doSend,
            "send",
            "(already-applied)",
          );
          log.info("bot", `[send] ${from.label} → ${to.label} (${amount} BOT, ${visibility})`, { txId });
        } catch (err) {
          const msg = (err as Error).message || "";
          // If the sender has unclaimed incoming notes, they show "amount 0
          // would underflow" until consumed. Drain them and retry once.
          if (/underflow|insufficient/i.test(msg)) {
            log.debug("bot", `[send] ${from.label} balance 0; draining pending notes and retrying`);
            await syncState().catch(() => undefined);
            const consumed = await consumeAllNotes(from.idHex, 5).catch(() => 0);
            if (consumed > 0) {
              log.success("bot", `Credited ${from.label} on demand (${consumed} note(s))`);
              const txId = await this.withTrackingRetry(
                [from.idHex, to.idHex],
                doSend,
                "send-retry",
                "(already-applied)",
              );
              log.info("bot", `[send] ${from.label} → ${to.label} (${amount} BOT, ${visibility})`, { txId });
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
        // Background-track the recipient so the next iteration that picks it
        // as a sender finds its full state already loaded. Best-effort —
        // failures here are non-fatal because the next action's
        // `withTrackingRetry` will recover.
        ensureTracked(to.idHex).catch(() => undefined);
        break;
      }
      case "consume": {
        const acct = pick(this.subAccounts);
        const consumed = await this.withTrackingRetry(
          [acct.idHex],
          () => consumeAllNotes(acct.idHex, randInt(1, 5)),
          "consume",
          0,
        );
        if (consumed === 0) {
          log.debug("bot", `[consume] no notes available for ${acct.label}`);
        }
        break;
      }
      case "mint": {
        if (!this.faucet) {
          log.warn("bot", "No faucet; skipping mint");
          return;
        }
        const to = pick(this.subAccounts);
        const amount = BigInt(randInt(cfg.minTransferAmount * 10, cfg.maxTransferAmount * 10));
        const txId = await this.withTrackingRetry(
          [this.faucet.idHex, to.idHex],
          () =>
            mintFromFaucet({
              faucet: this.faucet!.idHex,
              to: to.idHex,
              amount,
            }),
          "mint",
          "(already-applied)",
        );
        log.info("bot", `[mint] +${amount} BOT → ${to.label}`, { txId });
        break;
      }
      case "idle":
        log.debug("bot", "[idle] doing nothing this round");
        break;
      case "skip":
        // handled at loop level
        break;
    }
  }

  private checkAbort(): void {
    if (this.abortController?.signal.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
  }

  getStats(): BotStats {
    return { ...this.stats, actions: { ...this.stats.actions } };
  }

  getSubAccounts(): NamedAccount[] {
    return [...this.subAccounts];
  }

  getFaucet(): FaucetSpec | null {
    return this.faucet;
  }
}

export const bot = new BotEngine();
