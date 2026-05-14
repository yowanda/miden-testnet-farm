import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useClient } from "@/context/ClientContext";
import { consumeAllNotes, getConsumableNotes, listInputNotes, listOutputNotes } from "@/lib/miden";
import { log } from "@/lib/logger";
import { Inbox, ArrowUpRight, RefreshCw, Trash2 } from "lucide-react";

interface NoteRow {
  id: string;
  state: string;
  isPublic?: boolean;
}

export function NotesTab() {
  const client = useClient();
  const [inputs, setInputs] = React.useState<NoteRow[]>([]);
  const [outputs, setOutputs] = React.useState<NoteRow[]>([]);
  const [consumable, setConsumable] = React.useState<NoteRow[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [consuming, setConsuming] = React.useState(false);

  const summarize = React.useCallback((note: any): NoteRow => {
    let id = "?";
    let state = "?";
    try {
      id = note.id?.()?.toString?.() ?? note.id?.toString?.() ?? "?";
    } catch {/* ignore */}
    try {
      state = note.state?.()?.toString?.() ?? note.state ?? "?";
    } catch {/* ignore */}
    return { id, state };
  }, []);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const [ins, outs] = await Promise.all([listInputNotes(), listOutputNotes()]);
      setInputs(ins.map(summarize));
      setOutputs(outs.map(summarize));
      if (client.mainAccount) {
        const c = await getConsumableNotes(client.mainAccount.idHex);
        setConsumable(c.map(summarize));
      }
    } catch (err) {
      log.warn("notes", (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [client.mainAccount, summarize]);

  React.useEffect(() => {
    refresh().catch(() => undefined);
  }, [refresh]);

  const handleConsumeAll = async () => {
    if (!client.mainAccount) return;
    setConsuming(true);
    try {
      const n = await consumeAllNotes(client.mainAccount.idHex, 10);
      log.success("notes", `Consumed ${n} note(s)`);
      await refresh();
    } catch (err) {
      log.error("notes", (err as Error).message);
    } finally {
      setConsuming(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-primary" /> Consumable notes
              </CardTitle>
              <CardDescription>Notes addressed to your main account that are ready to consume.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
                <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
              </Button>
              <Button size="sm" onClick={handleConsumeAll} disabled={consuming || consumable.length === 0}>
                <Trash2 className="h-3 w-3" /> Consume all
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {consumable.length === 0 ? (
            <p className="text-sm text-muted-foreground">No consumable notes.</p>
          ) : (
            <ul className="space-y-1 text-xs font-mono">
              {consumable.map((n) => (
                <li key={n.id} className="truncate p-2 rounded bg-muted/50">{n.id}</li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Inbox className="h-3 w-3" /> Input notes ({inputs.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {inputs.length === 0 ? (
              <p className="text-xs text-muted-foreground">None.</p>
            ) : (
              <ul className="space-y-1 text-xs font-mono max-h-72 overflow-auto">
                {inputs.map((n) => (
                  <li key={n.id} className="truncate p-1.5 rounded bg-muted/40">
                    <span className="text-muted-foreground">[{n.state}]</span> {n.id}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ArrowUpRight className="h-3 w-3" /> Output notes ({outputs.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {outputs.length === 0 ? (
              <p className="text-xs text-muted-foreground">None.</p>
            ) : (
              <ul className="space-y-1 text-xs font-mono max-h-72 overflow-auto">
                {outputs.map((n) => (
                  <li key={n.id} className="truncate p-1.5 rounded bg-muted/40">
                    <span className="text-muted-foreground">[{n.state}]</span> {n.id}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
