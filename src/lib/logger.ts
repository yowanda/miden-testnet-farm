/**
 * In-memory + persistent log store for the bot.
 *
 * Each entry is a structured event so we can render it nicely (icons, colors)
 * and also serialize it for "export log" features. Only the most recent N
 * entries are kept in memory to avoid unbounded growth on long bot runs.
 */
import { getLocal, setLocal } from "./storage";

export type LogLevel = "info" | "success" | "warn" | "error" | "debug";

export interface LogEntry {
  id: number;
  ts: number;
  level: LogLevel;
  category: string;
  message: string;
  data?: unknown;
}

const LOG_KEY = "miden_app_log";
const MAX_ENTRIES = 500;

type Listener = (entries: LogEntry[]) => void;

class LogStore {
  private entries: LogEntry[] = [];
  private listeners = new Set<Listener>();
  private nextId = 1;

  constructor() {
    const persisted = getLocal<LogEntry[]>(LOG_KEY, []);
    if (Array.isArray(persisted)) {
      this.entries = persisted.slice(-MAX_ENTRIES);
      const maxId = this.entries.reduce((m, e) => Math.max(m, e.id), 0);
      this.nextId = maxId + 1;
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.entries);
    return () => this.listeners.delete(fn);
  }

  add(level: LogLevel, category: string, message: string, data?: unknown): void {
    const entry: LogEntry = {
      id: this.nextId++,
      ts: Date.now(),
      level,
      category,
      message,
      data,
    };
    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    }
    this.persist();
    this.notify();
  }

  clear(): void {
    this.entries = [];
    this.persist();
    this.notify();
  }

  getEntries(): LogEntry[] {
    return this.entries;
  }

  private notify(): void {
    const snapshot = this.entries.slice();
    for (const fn of this.listeners) fn(snapshot);
  }

  private persist(): void {
    // Persist a reduced copy (no large data blobs)
    const minimal = this.entries.slice(-100).map((e) => ({
      id: e.id,
      ts: e.ts,
      level: e.level,
      category: e.category,
      message: e.message,
    }));
    setLocal(LOG_KEY, minimal);
  }
}

export const logStore = new LogStore();

export const log = {
  info: (category: string, message: string, data?: unknown) =>
    logStore.add("info", category, message, data),
  success: (category: string, message: string, data?: unknown) =>
    logStore.add("success", category, message, data),
  warn: (category: string, message: string, data?: unknown) =>
    logStore.add("warn", category, message, data),
  error: (category: string, message: string, data?: unknown) =>
    logStore.add("error", category, message, data),
  debug: (category: string, message: string, data?: unknown) =>
    logStore.add("debug", category, message, data),
};
