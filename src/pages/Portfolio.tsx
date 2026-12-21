import { useSelector } from "react-redux";
import { BetRow } from "../components/BetRow";
import { useNostr } from "../context/Nostr";
import { selectBets } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { EmptyState } from "@/components/ui";

export function Portfolio() {
  const { pubkey } = useNostr();
  const bets = useSelector((state: RootState) =>
    selectBets(state, pubkey ?? ""),
  );

  if (bets.length === 0) {
    return (
      <EmptyState title="No bets yet">
        Pick a market and take an offer, or post your own.
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-3">
      {bets.map((bet) => (
        <BetRow key={bet.order.id} {...bet} />
      ))}
    </div>
  );
}
