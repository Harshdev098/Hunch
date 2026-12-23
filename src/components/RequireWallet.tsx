import { Link } from "react-router";
import { useWallet } from "../context/WalletManager";
import { Button, EmptyState } from "./ui";

export function RequireWallet({ children }: { children: React.ReactNode }) {
  const { wallet } = useWallet();
  if (wallet) return <>{children}</>;

  return (
    <EmptyState title="Connect a federation to use this page">
      Your bets and escrows live in the federation you connect to.
      <div className="mt-4">
        <Link to="/connect">
          <Button>Connect a federation</Button>
        </Link>
      </div>
    </EmptyState>
  );
}
