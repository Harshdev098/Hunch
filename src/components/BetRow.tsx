import { Link } from "react-router";
import { useBetEscrows } from "../hooks/useBetEscrows";
import { otherSide, takerStake } from "../hooks/useTrading";
import { PHASES, betPhase } from "../lib/lifecycle";
import type { Bet } from "../redux/slices/MarketSlice";
import type { Market, Match, Order, Side, Take } from "../types";
import { BetActions } from "./BetActions";
import { Card, SideBadge } from "./ui";
import { useNow } from "../hooks/useNow";

interface BetRowProps {
  market: Market;
  order: Order;
  match: Match;
  take: Take;
  result?: Side;
  asMaker: boolean;
}

export function BetRow({
  market,
  order,
  match,
  take,
  result,
  asMaker,
}: BetRowProps) {
  const bet: Bet = { market, order, match, take, result, asMaker };
  const { contracts, claimable, refresh } = useBetEscrows(bet);
  const now = useNow();
  const phase = betPhase({ market, result, contracts, claimable }, now);
  const mySide = asMaker ? order.side : otherSide(order.side);
  const myStake = asMaker ? order.stake : takerStake(order.stake, order.price);
  const pot = order.stake + takerStake(order.stake, order.price);
  const bothActive =
    contracts.length === 2 && contracts.every((c) => c?.status === "Active");

  return (
    <Card className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <SideBadge side={mySide}>You: {mySide}</SideBadge>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
            {PHASES[phase].title}
          </span>
        </div>
        <Link to={`/bet/${order.id}`} className="font-semibold hover:underline">
          {market.question}
        </Link>
        <p className="text-sm text-slate-500">
          {myStake} sats in · wins {pot} · tap for both escrows
        </p>
      </div>
      <BetActions
        bet={bet}
        phase={phase}
        claimable={claimable}
        bothActive={bothActive}
        onDone={refresh}
      />
    </Card>
  );
}
