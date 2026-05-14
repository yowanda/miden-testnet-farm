import * as React from "react";
import {
  getOrCreateAccount,
  type NamedAccount,
  syncState,
  TESTNET,
  wipeLocalStore,
} from "@/lib/miden";
import { loadPkey, savePkey, clearPkey, getPkeyStorageMode, setPkeyStorageMode, type PkeyStorageMode } from "@/lib/storage";
import { log } from "@/lib/logger";

interface ClientContextValue {
  pkey: string | null;
  storageMode: PkeyStorageMode;
  setStorageMode: (m: PkeyStorageMode) => void;
  connect: (pkey: string) => Promise<void>;
  disconnect: () => void;
  wipeAndReload: () => Promise<void>;
  mainAccount: NamedAccount | null;
  isConnecting: boolean;
  syncing: boolean;
  blockNum: number | null;
  refresh: () => Promise<void>;
  endpoints: typeof TESTNET;
}

const ClientContext = React.createContext<ClientContextValue | null>(null);

export function ClientProvider({ children }: { children: React.ReactNode }) {
  const [pkey, setPkey] = React.useState<string | null>(() => loadPkey());
  const [storageMode, setStorageModeState] = React.useState<PkeyStorageMode>(() => getPkeyStorageMode());
  const [mainAccount, setMainAccount] = React.useState<NamedAccount | null>(null);
  const [isConnecting, setIsConnecting] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [blockNum, setBlockNum] = React.useState<number | null>(null);

  const connect = React.useCallback(async (newPkey: string) => {
    setIsConnecting(true);
    try {
      savePkey(newPkey);
      setPkey(newPkey);
      const main = await getOrCreateAccount(newPkey, "main");
      setMainAccount(main);
      log.success("connect", `Main account: ${main.idHex}`);
      try {
        const r = await syncState();
        setBlockNum(r.blockNum);
      } catch (err) {
        log.warn("connect", `Initial sync failed: ${(err as Error).message}`);
      }
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnect = React.useCallback(() => {
    clearPkey();
    setPkey(null);
    setMainAccount(null);
    log.info("connect", "Disconnected");
  }, []);

  const wipeAndReload = React.useCallback(async () => {
    clearPkey();
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
    await wipeLocalStore();
    // Hard reload so the Web Worker rebuilds against an empty IndexedDB.
    window.location.reload();
  }, []);

  const setStorageMode = React.useCallback((m: PkeyStorageMode) => {
    setPkeyStorageMode(m);
    setStorageModeState(m);
    if (pkey) savePkey(pkey);
  }, [pkey]);

  const refresh = React.useCallback(async () => {
    setSyncing(true);
    try {
      const r = await syncState();
      setBlockNum(r.blockNum);
    } catch (err) {
      log.warn("sync", (err as Error).message);
    } finally {
      setSyncing(false);
    }
  }, []);

  React.useEffect(() => {
    // Periodic background sync (every 30s)
    if (!pkey) return;
    const i = setInterval(() => {
      refresh().catch(() => undefined);
    }, 30_000);
    return () => clearInterval(i);
  }, [pkey, refresh]);

  const value: ClientContextValue = {
    pkey,
    storageMode,
    setStorageMode,
    connect,
    disconnect,
    wipeAndReload,
    mainAccount,
    isConnecting,
    syncing,
    blockNum,
    refresh,
    endpoints: TESTNET,
  };

  return <ClientContext.Provider value={value}>{children}</ClientContext.Provider>;
}

export function useClient(): ClientContextValue {
  const v = React.useContext(ClientContext);
  if (!v) throw new Error("useClient must be used within ClientProvider");
  return v;
}
