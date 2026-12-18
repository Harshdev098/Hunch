import { useSelector } from "react-redux";
import { Link } from "react-router";
import { BetRow } from "../components/BetRow";
import { useNostr } from "../context/Nostr";
import { selectBets } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";

export function Portfolio() {
  const { pubkey } = useNostr();
  const bets = useSelector((state: RootState) =>
    selectBets(state, pubkey ?? ""),
  );

  if (bets.length === 0) {
    return (
      <p className="py-16 text-center text-slate-500">
        No bets yet.{" "}
        <Link to="/" className="underline">
          Browse markets
        </Link>
      </p>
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
