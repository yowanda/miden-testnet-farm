import * as React from "react";
import { useClient } from "@/context/ClientContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { Label } from "@/components/ui/Label";
import { randomSeed, bytesToHex, maskAddress } from "@/lib/keys";
import { Copy, Eraser, Eye, EyeOff, KeyRound, Plug, RefreshCw, Shuffle, X } from "lucide-react";

export function ConnectTab() {
  const client = useClient();
  const [input, setInput] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleGenerate = () => {
    const fresh = bytesToHex(randomSeed());
    setInput(fresh);
    setShow(true);
  };

  const handleConnect = async () => {
    setError(null);
    try {
      const clean = input.trim().replace(/^0x/i, "");
      if (clean.length < 8) {
        setError("Key looks too short. Paste your burner pkey hex (recommend ≥ 32 chars).");
        return;
      }
      await client.connect(clean);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCopy = (text: string) => navigator.clipboard.writeText(text);

  const handleWipe = async () => {
    if (
      !window.confirm(
        "Wipe all local Miden state? This deletes the IndexedDB store (accounts, faucets, notes) and reloads the page. Your pkey is safe \u2014 you can paste it back in.",
      )
    ) {
      return;
    }
    await client.wipeAndReload();
  };

  if (client.mainAccount) {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-primary" /> Connected (burner mode)
            </CardTitle>
            <CardDescription>Your main account is derived from the pkey. Same pkey = same account ID, always.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Main account ID</Label>
              <div className="flex items-center gap-2 mt-1">
                <code className="font-mono text-xs bg-muted px-2 py-1 rounded flex-1 break-all">{client.mainAccount.idHex}</code>
                <Button variant="outline" size="icon" onClick={() => handleCopy(client.mainAccount!.idHex)} title="Copy">
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-xs text-muted-foreground">
                Block #{client.blockNum ?? "—"} {client.syncing && "(syncing)"}
              </div>
              <Button variant="outline" size="sm" onClick={() => client.refresh()} disabled={client.syncing}>
                <RefreshCw className={`h-3 w-3 ${client.syncing ? "animate-spin" : ""}`} /> Sync
              </Button>
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <div className="space-y-0.5">
                <Label className="text-xs">Remember pkey across tabs</Label>
                <p className="text-xs text-muted-foreground">
                  {client.storageMode === "persist" ? "localStorage (bot survives reload)" : "sessionStorage (cleared on tab close)"}
                </p>
              </div>
              <Switch checked={client.storageMode === "persist"} onCheckedChange={(v) => client.setStorageMode(v ? "persist" : "session")} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={handleWipe} title="Wipe IndexedDB and reload">
                <Eraser className="h-3 w-3" /> Reset local store
              </Button>
              <Button variant="destructive" size="sm" onClick={() => client.disconnect()}>
                <X className="h-3 w-3" /> Disconnect
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" /> Connect a burner key
          </CardTitle>
          <CardDescription>
            Paste a burner private key hex. The key is hashed locally to derive your Miden account seed and never leaves this tab.
            You can also generate a fresh random one — but make sure to back it up before relying on the resulting account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="pkey">Burner key (hex)</Label>
            <div className="flex gap-2 mt-1">
              <Input
                id="pkey"
                type={show ? "text" : "password"}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="0x… or hex without prefix"
                className="font-mono text-xs"
                autoComplete="off"
                spellCheck={false}
              />
              <Button variant="outline" size="icon" onClick={() => setShow(!show)} title={show ? "Hide" : "Show"}>
                {show ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              </Button>
              <Button variant="outline" size="icon" onClick={handleGenerate} title="Generate random">
                <Shuffle className="h-3 w-3" />
              </Button>
            </div>
            {input && <p className="text-xs text-muted-foreground mt-1 font-mono">{maskAddress(input, 10, 8)}</p>}
          </div>
          <div className="flex items-center justify-between border rounded-md p-3">
            <div>
              <Label className="text-xs">Remember key across tab reloads</Label>
              <p className="text-xs text-muted-foreground mt-1">
                {client.storageMode === "persist"
                  ? "Will be stored in localStorage (less secure, but bot survives reload)"
                  : "Cleared the moment you close the tab"}
              </p>
            </div>
            <Switch checked={client.storageMode === "persist"} onCheckedChange={(v) => client.setStorageMode(v ? "persist" : "session")} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button onClick={handleConnect} disabled={client.isConnecting} className="w-full">
            {client.isConnecting ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" /> Connecting…
              </>
            ) : (
              <>
                <Plug className="h-3 w-3" /> Connect & derive main account
              </>
            )}
          </Button>
          <div className="flex justify-center pt-2">
            <Button variant="ghost" size="sm" onClick={handleWipe} title="Wipe IndexedDB and reload">
              <Eraser className="h-3 w-3" /> Reset local store
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
