import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { ExternalLink, Globe } from "lucide-react";

interface EcoLink {
  name: string;
  url: string;
  category: string;
  description: string;
  notes?: string;
}

const ECOSYSTEM: EcoLink[] = [
  {
    name: "ZoroSwap",
    url: "https://zoroswap.com",
    category: "DEX",
    description: "Official Miden testnet decentralized exchange. Swap test tokens to generate real swap activity on-chain.",
    notes: "Open source, listed on miden.xyz/ecosystem.",
  },
  {
    name: "Qash",
    url: "https://qash.io",
    category: "Payments",
    description: "Privacy-preserving payments dApp on Miden. Send & receive tokens with confidential notes.",
  },
  {
    name: "Lumina",
    url: "https://luminadex.com",
    category: "DEX",
    description: "Order-book DEX on Miden testnet — alternative trading venue alongside ZoroSwap.",
  },
  {
    name: "Dome",
    url: "https://dome.fi",
    category: "Lending",
    description: "Lending protocol on Miden. Supply & borrow test assets to generate lending activity.",
  },
  {
    name: "MidenScan",
    url: "https://midenscan.com",
    category: "Explorer",
    description: "Block explorer for Miden testnet. View accounts, transactions, and notes.",
  },
  {
    name: "Official faucet",
    url: "https://faucet.testnet.miden.io",
    category: "Faucet",
    description: "Public testnet faucet, rate-limited per account.",
  },
  {
    name: "Miden Docs",
    url: "https://docs.miden.xyz",
    category: "Docs",
    description: "Official protocol & SDK documentation.",
  },
  {
    name: "Miden GitHub",
    url: "https://github.com/0xMiden",
    category: "Source",
    description: "Open-source repos for the protocol, SDK, faucet, and explorer.",
  },
];

export function EcosystemTab() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" /> Ecosystem dApps
          </CardTitle>
          <CardDescription>
            Direct links to verified Miden testnet dApps and tooling. Interacting with these counts as ecosystem activity for any retroactive airdrop snapshots.
            We do NOT proxy or reimplement them — click through and use them directly with your account ID.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ECOSYSTEM.map((l) => (
              <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer" className="block border rounded-md p-3 hover:border-primary transition-colors group">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm">{l.name}</h3>
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{l.category}</span>
                  </div>
                  <ExternalLink className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                </div>
                <p className="text-xs text-muted-foreground">{l.description}</p>
                {l.notes && <p className="text-xs text-primary/80 mt-1">{l.notes}</p>}
              </a>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
