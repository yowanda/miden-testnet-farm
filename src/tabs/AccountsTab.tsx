import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useClient } from "@/context/ClientContext";
import { explorerAccountUrl, getDetails, getOrCreateAccount, listAccounts } from "@/lib/miden";
import { ExternalLink, Plus, RefreshCw, Wallet } from "lucide-react";
import { log } from "@/lib/logger";
import type { AccountHeader } from "@miden-sdk/miden-sdk";

interface AccountRow {
  id: string;
  isFaucet: boolean;
  isPublic: boolean;
  isNew: boolean;
}

function toRow(h: AccountHeader): AccountRow {
  return {
    id: h.id().toString(),
    isFaucet: false,
    isPublic: false,
    isNew: false,
  };
}

export function AccountsTab() {
  const client = useClient();
  const [rows, setRows] = React.useState<AccountRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const headers = await listAccounts();
      const detailed = await Promise.all(
        headers.map(async (h) => {
          const id = h.id().toString();
          try {
            const d = await getDetails(id);
            return {
              id,
              isFaucet: d.account.isFaucet(),
              isPublic: d.account.isPublic(),
              isNew: d.account.isNew(),
            };
          } catch {
            return toRow(h);
          }
        }),
      );
      setRows(detailed);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    refresh().catch((err) => log.warn("accounts", (err as Error).message));
  }, [refresh]);

  const handleAddSub = async () => {
    if (!client.pkey) return;
    setCreating(true);
    try {
      const idx = rows.length;
      const label = `sub_${idx}`;
      await getOrCreateAccount(client.pkey, label);
      await refresh();
    } catch (err) {
      log.error("accounts", (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" /> Accounts
              </CardTitle>
              <CardDescription>All Miden accounts in this browser's local store.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
              </Button>
              <Button size="sm" onClick={handleAddSub} disabled={creating || !client.pkey}>
                <Plus className="h-3 w-3" /> Add sub-account
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No accounts yet. Connect a key on the Connect tab.</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="border rounded-md p-3 flex items-center justify-between hover:bg-accent/40 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      {r.isFaucet && (
                        <span className="bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 px-1.5 py-0.5 rounded">faucet</span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded ${r.isPublic ? "bg-green-500/15 text-green-700 dark:text-green-400" : "bg-blue-500/15 text-blue-700 dark:text-blue-400"}`}>
                        {r.isPublic ? "public" : "private"}
                      </span>
                      {r.isNew && (
                        <span className="bg-orange-500/15 text-orange-700 dark:text-orange-400 px-1.5 py-0.5 rounded">new</span>
                      )}
                    </div>
                    <code className="font-mono text-xs break-all">{r.id}</code>
                  </div>
                  <a href={explorerAccountUrl(r.id)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs flex items-center gap-1 ml-2">
                    MidenScan <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
