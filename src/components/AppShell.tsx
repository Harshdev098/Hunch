import { useState } from "react";
import { NavLink, Outlet } from "react-router";
import { npubEncode } from "nostr-tools/nip19";
import { Plus, ShieldCheck, TrendingUp, Wallet } from "lucide-react";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { DepositDialog } from "./DepositDialog";
import { Button } from "./ui";

const NAV = [
  { to: "/", label: "Markets", icon: TrendingUp, end: true },
  { to: "/bets", label: "My bets", icon: Wallet, end: false },
  { to: "/escrows", label: "Escrows", icon: ShieldCheck, end: false },
];

export function AppShell() {
  const { wallet, balanceSats } = useWallet();
  const { pubkey, readOnly, logout } = useNostr();
  const [depositOpen, setDepositOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <NavLink to="/" className="text-xl font-extrabold tracking-tight">
            Hunch<span className="text-brand">.</span>
          </NavLink>
          <nav className="hidden gap-1 md:flex">
            {NAV.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-brand-soft text-brand" : "text-slate-500 hover:text-ink"}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {wallet && (
              <>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">
                  {balanceSats.toLocaleString()} sats
                </span>
                <Button
                  size="sm"
                  variant="brand"
                  onClick={() => setDepositOpen(true)}
                >
                  <Plus size={14} /> Deposit
                </Button>
              </>
            )}
            {pubkey && (
              <button
                onClick={logout}
                title="Log out"
                className="hidden rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 sm:block"
              >
                {npubEncode(pubkey).slice(0, 10)}… · Log out
              </button>
            )}
          </div>
        </div>
      </header>

      {readOnly && (
        <div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
          Read-only mode: you can browse markets but not trade. Log out and sign
          in with an extension or private key to trade.
        </div>
      )}

      <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-6 md:pb-10">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white md:hidden">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2 text-xs font-semibold ${isActive ? "text-brand" : "text-slate-500"}`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
      {depositOpen && <DepositDialog onClose={() => setDepositOpen(false)} />}
    </div>
  );
}
