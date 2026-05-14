import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Switch } from "@/components/ui/Switch";
import { useClient } from "@/context/ClientContext";
import { bot, type BotConfig, loadConfig } from "@/lib/bot";
import { logStore, type LogEntry } from "@/lib/logger";
import { formatDuration } from "@/lib/rng";
import { Bot, Play, Square, Trash2, Activity, Clock, Shield, Cpu } from "lucide-react";

const LEVEL_COLORS: Record<LogEntry["level"], string> = {
  info: "text-blue-700 dark:text-blue-300",
  success: "text-emerald-700 dark:text-emerald-300",
  warn: "text-yellow-700 dark:text-yellow-300",
  error: "text-rose-700 dark:text-rose-300",
  debug: "text-muted-foreground",
};

function NumberField({ label, value, onChange, min, max, step = 1, help }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; help?: string }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type="number" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
      {help && <p className="text-[10px] text-muted-foreground mt-1">{help}</p>}
    </div>
  );
}

export function BotTab() {
  const client = useClient();
  const [cfg, setCfg] = React.useState<BotConfig>(() => loadConfig());
  const [stats, setStats] = React.useState(bot.getStats());
  const [logs, setLogs] = React.useState<LogEntry[]>(logStore.getEntries());
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    return bot.subscribe(setStats);
  }, []);

  React.useEffect(() => {
    return logStore.subscribe((entries) => {
      // Show most recent first, only bot/connect/tx categories
      const filtered = entries.filter((e) => ["bot", "tx", "connect", "faucet", "client", "send", "notes"].includes(e.category));
      setLogs(filtered.slice(-200).reverse());
    });
  }, []);

  // Tick every second to refresh "next action in …" countdown
  React.useEffect(() => {
    const i = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, []);

  const handleStart = () => {
    if (!client.pkey) return;
    bot.start(client.pkey, cfg).catch(() => undefined);
  };

  const elapsedMs = stats.startedAt ? Date.now() - stats.startedAt : 0;
  const remainingMs = stats.nextActionAt ? Math.max(0, stats.nextActionAt - Date.now()) : 0;
  // Suppress unused-var lint warning for tick (used for re-render only)
  void tick;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-1 space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-primary" /> Automation
            </CardTitle>
            <CardDescription className="text-xs">Loop random actions across rotating sub-accounts.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <NumberField
              label="Sub-accounts to rotate through"
              value={cfg.numSubAccounts}
              onChange={(n) => setCfg({ ...cfg, numSubAccounts: Math.max(2, Math.min(20, n)) })}
              min={2}
              max={20}
              help="More accounts ⇒ less clustering, but each account costs one local-prove for setup."
            />
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Min interval (ms)" value={cfg.minIntervalMs} onChange={(n) => setCfg({ ...cfg, minIntervalMs: n })} min={5_000} step={1000} />
              <NumberField label="Max interval (ms)" value={cfg.maxIntervalMs} onChange={(n) => setCfg({ ...cfg, maxIntervalMs: n })} min={10_000} step={5000} />
            </div>
            <p className="text-[10px] text-muted-foreground -mt-2">Log-uniform pick. Default 60s–15min.</p>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Quiet from (hour)" value={cfg.quietFromHour} onChange={(n) => setCfg({ ...cfg, quietFromHour: Math.max(0, Math.min(23, n)) })} min={0} max={23} />
              <NumberField label="Quiet to (hour)" value={cfg.quietToHour} onChange={(n) => setCfg({ ...cfg, quietToHour: Math.max(0, Math.min(23, n)) })} min={0} max={23} help="Set equal values to disable." />
            </div>
            <NumberField label="Random skip probability (0–1)" value={cfg.skipProbability} onChange={(n) => setCfg({ ...cfg, skipProbability: Math.max(0, Math.min(1, n)) })} min={0} max={1} step={0.05} help="Chance of doing nothing this iteration (mimics human distraction)." />
            <div className="border-t pt-3 space-y-2">
              <Label className="text-xs flex items-center gap-1"><Activity className="h-3 w-3" /> Action weights</Label>
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Send" value={cfg.weightSend} onChange={(n) => setCfg({ ...cfg, weightSend: n })} min={0} />
                <NumberField label="Consume" value={cfg.weightConsume} onChange={(n) => setCfg({ ...cfg, weightConsume: n })} min={0} />
                <NumberField label="Mint" value={cfg.weightMint} onChange={(n) => setCfg({ ...cfg, weightMint: n })} min={0} />
                <NumberField label="Idle" value={cfg.weightIdle} onChange={(n) => setCfg({ ...cfg, weightIdle: n })} min={0} />
              </div>
            </div>
            <div className="border-t pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs">Use local faucet for internal volume</Label>
                  <p className="text-[10px] text-muted-foreground">Creates a private FungibleFaucet you own. Used for send/mint loops without rate-limit.</p>
                </div>
                <Switch checked={cfg.useLocalFaucet} onCheckedChange={(v) => setCfg({ ...cfg, useLocalFaucet: v })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Min transfer" value={cfg.minTransferAmount} onChange={(n) => setCfg({ ...cfg, minTransferAmount: n })} min={1} />
                <NumberField label="Max transfer" value={cfg.maxTransferAmount} onChange={(n) => setCfg({ ...cfg, maxTransferAmount: n })} min={1} />
              </div>
            </div>
            <div className="flex gap-2 pt-2 border-t">
              {!bot.isRunning() ? (
                <Button onClick={handleStart} disabled={!client.pkey || !client.mainAccount} className="flex-1">
                  <Play className="h-3 w-3" /> Start bot
                </Button>
              ) : (
                <Button onClick={() => bot.stop()} variant="destructive" className="flex-1">
                  <Square className="h-3 w-3" /> Stop bot
                </Button>
              )}
            </div>
            {!client.pkey && <p className="text-xs text-yellow-600 dark:text-yellow-400">Connect a key first.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="lg:col-span-2 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Cpu className="h-3 w-3" /> Status</div>
              <div className="text-base font-semibold capitalize mt-1">{stats.state}</div>
              {stats.state === "sleeping" && remainingMs > 0 && (
                <div className="text-[10px] text-muted-foreground">resumes in {formatDuration(remainingMs)}</div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Uptime</div>
              <div className="text-base font-semibold mt-1">{formatDuration(elapsedMs)}</div>
              <div className="text-[10px] text-muted-foreground">{stats.iterations} cycles</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Shield className="h-3 w-3" /> Success / fail</div>
              <div className="text-base font-semibold mt-1">{stats.successes} / {stats.failures}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Activity className="h-3 w-3" /> Next action</div>
              <div className="text-base font-semibold mt-1">
                {stats.state === "running" && remainingMs > 0 ? `in ${formatDuration(remainingMs)}` : "—"}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Action breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-5 gap-2 text-center">
              {(["send", "consume", "mint", "idle", "skip"] as const).map((a) => (
                <div key={a} className="bg-muted/40 rounded p-2">
                  <div className="text-xs text-muted-foreground capitalize">{a}</div>
                  <div className="text-lg font-mono">{stats.actions[a]}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Live log</CardTitle>
              <Button variant="outline" size="sm" onClick={() => logStore.clear()}>
                <Trash2 className="h-3 w-3" /> Clear
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="bg-black/80 dark:bg-black/60 rounded-md p-3 text-xs font-mono max-h-[480px] overflow-auto space-y-1">
              {logs.length === 0 ? (
                <div className="text-muted-foreground">No log entries yet.</div>
              ) : (
                logs.map((e) => (
                  <div key={e.id} className={`${LEVEL_COLORS[e.level]} break-all`}>
                    <span className="text-muted-foreground">[{new Date(e.ts).toLocaleTimeString()}]</span>{" "}
                    <span className="font-semibold">{e.category}</span>{" "}
                    {e.message}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
