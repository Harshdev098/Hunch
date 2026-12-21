import { useSelector } from "react-redux";
import { useNostr } from "../context/Nostr";
import { otherSide, useTrading } from "../hooks/useTrading";
import type { BetPhase } from "../lib/lifecycle";
import { settlementFor, type Bet } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { Button } from "./ui";

interface BetActionsProps {
  bet: Bet;
  phase: BetPhase;
  claimable: number;
  bothActive: boolean;
  onDone: () => void;
}

export function BetActions({
  bet,
  phase,
  claimable,
  bothActive,
  onDone,
}: BetActionsProps) {
  const { pubkey } = useNostr();
  const { collect, concede, applySettlement, busy } = useTrading();
  const settlement = useSelector((state: RootState) =>
    settlementFor(state.market.settlements, bet.order, bet.take),
  );
  const mySide = bet.asMaker ? bet.order.side : otherSide(bet.order.side);
  const lost = bet.result !== undefined && bet.result !== mySide;

  if (phase === "claimable") {
    return (
      <Button
        variant="yes"
        disabled={busy}
        onClick={() => collect(bet).then(onDone)}
      >
        Claim {claimable} sats
      </Button>
    );
  }
  if (phase === "oracle_silent") {
    return (
      <Button disabled={busy} onClick={() => collect(bet).then(onDone)}>
        Refund my stake
      </Button>
    );
  }
  if (phase !== "ready") return null;

  if (settlement && settlement.author !== pubkey && bothActive) {
    return (
      <Button
        variant="yes"
        disabled={busy}
        onClick={() => applySettlement(bet, settlement).then(onDone)}
      >
        Accept concession
      </Button>
    );
  }
  if (lost) {
    return bothActive && !settlement ? (
      <Button
        variant="ghost"
        disabled={busy}
        onClick={() => concede(bet).then(onDone)}
      >
        Concede and skip the wait
      </Button>
    ) : null;
  }
  return (
    <Button disabled={busy} onClick={() => collect(bet).then(onDone)}>
      Settle and collect
    </Button>
  );
}
