import { useState } from "react";
import { NavLink } from "react-router";
import { useWallet } from "../context/WalletManager";
import { DepositDialog } from "./DepositDialog";
import { Button } from "./ui";
import { useNostr } from "../context/Nostr";
import { npubEncode } from "nostr-tools/nip19";

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-white/15 text-white" : "text-slate-300 hover:text-white"}`;

export function Header() {
  const { balanceSats } = useWallet();
  const [depositOpen, setDepositOpen] = useState(false);
  const { pubkey, logout } = useNostr();

  return (
    <header className="bg-ink">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3">
        <NavLink
          to="/"
          className="mr-4 text-2xl font-extrabold tracking-tight text-white"
        >
          Hunch<span className="text-brand">.</span>
        </NavLink>
        <nav className="flex gap-1">
          <NavLink to="/" end className={navClass}>
            Markets
          </NavLink>
          <NavLink to="/bets" className={navClass}>
            My bets
          </NavLink>
          <NavLink to="/escrows" className={navClass}>
            Escrows
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {pubkey && (
            <Button variant="ghost" onClick={logout}>
              {npubEncode(pubkey).slice(0, 12)}… · Log out
            </Button>
          )}{" "}
          <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white">
            {balanceSats.toLocaleString()} sats
          </span>
          <Button variant="brand" onClick={() => setDepositOpen(true)}>
            Deposit
          </Button>
        </div>
      </div>
      {depositOpen && <DepositDialog onClose={() => setDepositOpen(false)} />}
    </header>
  );
}
