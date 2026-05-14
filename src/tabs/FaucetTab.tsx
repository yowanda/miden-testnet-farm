import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { useClient } from "@/context/ClientContext";
import { createLocalFaucet, mintFromFaucet, TESTNET } from "@/lib/miden";
import { Coins, ExternalLink, Sprout } from "lucide-react";
import { log } from "@/lib/logger";

export function FaucetTab() {
  const client = useClient();
  const [busy, setBusy] = React.useState(false);
  const [symbol, setSymbol] = React.useState("MYBOT");
  const [decimals, setDecimals] = React.useState("6");
  const [maxSupply, setMaxSupply] = React.useState("1000000000");
  const [faucetId, setFaucetId] = React.useState<string | null>(() => localStorage.getItem("miden_bot_faucet_id"));
  const [mintTo, setMintTo] = React.useState(client.mainAccount?.idHex ?? "");
  const [mintAmount, setMintAmount] = React.useState("1000");

  React.useEffect(() => {
    if (client.mainAccount && !mintTo) {
      setMintTo(client.mainAccount.idHex);
    }
  }, [client.mainAccount, mintTo]);

  const officialUrl = client.mainAccount
    ? `${TESTNET.faucetWeb}/?address=${encodeURIComponent(client.mainAccount.idHex)}`
    : TESTNET.faucetWeb;

  const handleCreateFaucet = async () => {
    setBusy(true);
    try {
      const f = await createLocalFaucet({
        symbol: symbol.toUpperCase(),
        decimals: Number(decimals),
        maxSupply: BigInt(maxSupply),
      });
      localStorage.setItem("miden_bot_faucet_id", f.idHex);
      setFaucetId(f.idHex);
    } catch (err) {
      log.error("faucet", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleMint = async () => {
    if (!faucetId || !mintTo) return;
    setBusy(true);
    try {
      const txId = await mintFromFaucet({
        faucet: faucetId,
        to: mintTo.trim(),
        amount: BigInt(mintAmount),
      });
      log.success("faucet", `Minted ${mintAmount} → ${mintTo.slice(0, 14)}…`, { txId });
    } catch (err) {
      log.error("faucet", (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-primary" /> Official testnet faucet
          </CardTitle>
          <CardDescription>
            Rate-limited public faucet at <code className="text-xs">faucet.testnet.miden.io</code>. Use this for ecosystem activity that counts toward retroactive
            airdrop eligibility. The button below opens the faucet in a new tab with your address pre-filled.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <a href={officialUrl} target="_blank" rel="noopener noreferrer">
            <Button variant="outline">
              <ExternalLink className="h-3 w-3" /> Open official faucet
            </Button>
          </a>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sprout className="h-4 w-4 text-primary" /> Local faucet (your own)
          </CardTitle>
          <CardDescription>
            Create a private fungible faucet you control. Useful for high-volume bot loops where you don't want to hammer the public faucet's rate limit.
            Tokens minted here are valid testnet notes and contribute to transactional activity on-chain.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {faucetId ? (
            <div className="border rounded-md p-3 bg-muted/30">
              <Label className="text-xs">Existing local faucet</Label>
              <code className="font-mono text-xs break-all block mt-1">{faucetId}</code>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label htmlFor="sym">Symbol</Label>
                <Input id="sym" value={symbol} onChange={(e) => setSymbol(e.target.value)} maxLength={6} />
              </div>
              <div>
                <Label htmlFor="dec">Decimals</Label>
                <Input id="dec" value={decimals} onChange={(e) => setDecimals(e.target.value)} type="number" />
              </div>
              <div>
                <Label htmlFor="max">Max supply</Label>
                <Input id="max" value={maxSupply} onChange={(e) => setMaxSupply(e.target.value)} type="number" />
              </div>
            </div>
          )}
          {!faucetId && (
            <Button onClick={handleCreateFaucet} disabled={busy}>
              <Sprout className="h-3 w-3" /> Create local faucet
            </Button>
          )}
          {faucetId && (
            <div className="border-t pt-4 space-y-3">
              <Label className="text-sm font-semibold">Mint tokens to an account</Label>
              <div>
                <Label htmlFor="mintTo" className="text-xs">Recipient (account hex)</Label>
                <Input id="mintTo" value={mintTo} onChange={(e) => setMintTo(e.target.value)} className="font-mono text-xs" />
              </div>
              <div>
                <Label htmlFor="mintAmt" className="text-xs">Amount</Label>
                <Input id="mintAmt" value={mintAmount} onChange={(e) => setMintAmount(e.target.value)} type="number" />
              </div>
              <Button onClick={handleMint} disabled={busy || !mintTo}>
                <Coins className="h-3 w-3" /> Mint
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
