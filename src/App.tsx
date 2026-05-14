import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { ClientProvider, useClient } from "@/context/ClientContext";
import { ConnectTab } from "@/tabs/ConnectTab";
import { AccountsTab } from "@/tabs/AccountsTab";
import { FaucetTab } from "@/tabs/FaucetTab";
import { SendTab } from "@/tabs/SendTab";
import { NotesTab } from "@/tabs/NotesTab";
import { ActivityTab } from "@/tabs/ActivityTab";
import { EcosystemTab } from "@/tabs/EcosystemTab";
import { BotTab } from "@/tabs/BotTab";
import { Bot, Coins, Globe, History, KeyRound, Mail, Send, Wallet } from "lucide-react";

function Header() {
  const client = useClient();
  return (
    <header className="border-b bg-card/50 backdrop-blur sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded bg-primary text-primary-foreground flex items-center justify-center font-bold">
            M
          </div>
          <div>
            <h1 className="font-semibold text-base leading-tight">Miden Testnet Farm</h1>
            <p className="text-[10px] text-muted-foreground leading-none">Burner-mode automation · Client-side only · No backend</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {client.mainAccount && (
            <>
              <span className="hidden md:inline-flex items-center gap-1 text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                block #{client.blockNum ?? "?"}
              </span>
              <span className="bg-muted px-2 py-1 rounded font-mono">
                {client.mainAccount.idHex.slice(0, 10)}…{client.mainAccount.idHex.slice(-6)}
              </span>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function AppShell() {
  const [tab, setTab] = React.useState("connect");
  return (
    <div className="min-h-screen">
      <Header />
      <main className="max-w-7xl mx-auto px-4 py-6">
        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="mb-4 overflow-x-auto">
            <TabsTrigger value="connect"><KeyRound className="h-3 w-3 mr-1.5" /> Connect</TabsTrigger>
            <TabsTrigger value="accounts"><Wallet className="h-3 w-3 mr-1.5" /> Accounts</TabsTrigger>
            <TabsTrigger value="faucet"><Coins className="h-3 w-3 mr-1.5" /> Faucet</TabsTrigger>
            <TabsTrigger value="send"><Send className="h-3 w-3 mr-1.5" /> Send</TabsTrigger>
            <TabsTrigger value="notes"><Mail className="h-3 w-3 mr-1.5" /> Notes</TabsTrigger>
            <TabsTrigger value="bot"><Bot className="h-3 w-3 mr-1.5" /> Bot</TabsTrigger>
            <TabsTrigger value="activity"><History className="h-3 w-3 mr-1.5" /> Activity</TabsTrigger>
            <TabsTrigger value="ecosystem"><Globe className="h-3 w-3 mr-1.5" /> Ecosystem</TabsTrigger>
          </TabsList>
          <TabsContent value="connect"><ConnectTab /></TabsContent>
          <TabsContent value="accounts"><AccountsTab /></TabsContent>
          <TabsContent value="faucet"><FaucetTab /></TabsContent>
          <TabsContent value="send"><SendTab /></TabsContent>
          <TabsContent value="notes"><NotesTab /></TabsContent>
          <TabsContent value="bot"><BotTab /></TabsContent>
          <TabsContent value="activity"><ActivityTab /></TabsContent>
          <TabsContent value="ecosystem"><EcosystemTab /></TabsContent>
        </Tabs>
      </main>
      <footer className="border-t mt-12">
        <div className="max-w-7xl mx-auto px-4 py-4 text-xs text-muted-foreground flex flex-col md:flex-row gap-2 justify-between">
          <div>
            Built for active Miden testnet participation. Private key never leaves the browser. All proving runs locally in a Web Worker.
          </div>
          <div className="flex gap-3">
            <a href="https://midenscan.com" target="_blank" rel="noopener noreferrer" className="hover:text-primary">MidenScan</a>
            <a href="https://docs.miden.xyz" target="_blank" rel="noopener noreferrer" className="hover:text-primary">Docs</a>
            <a href="https://github.com/0xMiden" target="_blank" rel="noopener noreferrer" className="hover:text-primary">GitHub</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ClientProvider>
      <AppShell />
    </ClientProvider>
  );
}
