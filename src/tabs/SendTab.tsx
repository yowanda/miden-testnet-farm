import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useClient } from "@/context/ClientContext";
import { sendTokens } from "@/lib/miden";
import { Send } from "lucide-react";
import { log } from "@/lib/logger";

export function SendTab() {
  const client = useClient();
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [token, setToken] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [visibility, setVisibility] = React.useState<"public" | "private">("public");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (client.mainAccount && !from) setFrom(client.mainAccount.idHex);
    const faucetId = localStorage.getItem("miden_bot_faucet_id");
    if (faucetId && !token) setToken(faucetId);
  }, [client.mainAccount, from, token]);

  const handleSend = async () => {
    setBusy(true);
    setResult(null);
    try {
      const txId = await sendTokens({
        from: from.trim(),
        to: to.trim(),
        token: token.trim(),
        amount: BigInt(amount),
        visibility,
      });
      setResult(txId);
    } catch (err) {
      log.error("send", (err as Error).message);
      setResult(`Error: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-4 w-4 text-primary" /> Send P2ID transfer
          </CardTitle>
          <CardDescription>
            Pay-to-ID note targeted at a specific recipient. Choose public for explorer-visible notes or private for transport-only notes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label htmlFor="from" className="text-xs">From account</Label>
            <Input id="from" value={from} onChange={(e) => setFrom(e.target.value)} className="font-mono text-xs" />
          </div>
          <div>
            <Label htmlFor="to" className="text-xs">To account</Label>
            <Input id="to" value={to} onChange={(e) => setTo(e.target.value)} className="font-mono text-xs" placeholder="0x… recipient account ID" />
          </div>
          <div>
            <Label htmlFor="tok" className="text-xs">Token (faucet account ID)</Label>
            <Input id="tok" value={token} onChange={(e) => setToken(e.target.value)} className="font-mono text-xs" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="amt" className="text-xs">Amount</Label>
              <Input id="amt" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Visibility</Label>
              <div className="flex gap-2 mt-1">
                <Button variant={visibility === "public" ? "primary" : "outline"} size="sm" onClick={() => setVisibility("public")}>Public</Button>
                <Button variant={visibility === "private" ? "primary" : "outline"} size="sm" onClick={() => setVisibility("private")}>Private</Button>
              </div>
            </div>
          </div>
          <Button onClick={handleSend} disabled={busy || !from || !to || !token || !amount}>
            <Send className="h-3 w-3" /> {busy ? "Submitting…" : "Send"}
          </Button>
          {result && (
            <div className="text-xs font-mono p-2 rounded bg-muted break-all">{result}</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
