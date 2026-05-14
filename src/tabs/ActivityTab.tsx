import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { explorerAccountUrl, explorerTxUrl, listTransactions } from "@/lib/miden";
import { ExternalLink, History, RefreshCw } from "lucide-react";
import { log } from "@/lib/logger";

interface TxRow {
  txId: string;
  account: string;
  status: string;
  ts?: number;
}

export function ActivityTab() {
  const [rows, setRows] = React.useState<TxRow[]>([]);
  const [loading, setLoading] = React.useState(false);

  const summarize = (r: any): TxRow => {
    let txId = "?";
    let account = "?";
    let status = "?";
    try { txId = r.id?.()?.toString?.() ?? r.txId?.toString?.() ?? "?"; } catch {/* */}
    try { account = r.account?.()?.toString?.() ?? r.accountId?.toString?.() ?? "?"; } catch {/* */}
    try { status = r.status?.()?.toString?.() ?? r.status ?? "?"; } catch {/* */}
    return { txId, account, status };
  };

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const list = await listTransactions();
      const mapped = list.map(summarize);
      // Newest first
      mapped.reverse();
      setRows(mapped);
    } catch (err) {
      log.warn("activity", (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    refresh().catch(() => undefined);
    const i = setInterval(() => refresh().catch(() => undefined), 15_000);
    return () => clearInterval(i);
  }, [refresh]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary" /> Transaction history
              </CardTitle>
              <CardDescription>
                Local transaction record. Click an ID to open MidenScan for full chain details.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No transactions yet.</p>
          ) : (
            <div className="space-y-1">
              {rows.map((r, idx) => (
                <div key={`${r.txId}-${idx}`} className="p-2 rounded bg-muted/40 hover:bg-muted/60 transition-colors flex flex-col md:flex-row md:items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <code className="font-mono text-xs break-all">{r.txId}</code>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      from <a href={explorerAccountUrl(r.account)} target="_blank" rel="noopener noreferrer" className="hover:underline">{r.account.slice(0, 16)}…</a> · {r.status}
                    </div>
                  </div>
                  <a href={explorerTxUrl(r.txId)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs flex items-center gap-1">
                    <ExternalLink className="h-3 w-3" /> MidenScan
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
