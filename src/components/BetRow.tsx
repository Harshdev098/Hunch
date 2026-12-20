import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { otherSide, takerStake, useTrading } from "../hooks/useTrading";
import type { Contract, Market, Match, Order, Side, Take } from "../types";
import { Button, Card, SideBadge } from "./ui";
import { useSelector } from "react-redux";
import { settlementFor } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";

const FINAL = ["Released", "Refunded", "Split"];

// What the player can do next, read from the escrow states. Null means nothing to do right now.
function nextAction(
  contracts: (Contract | null)[],
  claimable: number,
): string | null {
  const now = Date.now() / 1000;
  if (claimable > 0) return `Claim ${claimable} sats`;
  if (contracts.some((c) => c?.status === "Active" && now >= c.timeout))
    return "Bring in the oracle";
  if (
    contracts.some(
      (c) =>
        c?.status === "Disputed" &&
        c.resolveBy !== undefined &&
        now > c.resolveBy,
    )
  ) {
    return "Oracle is silent: refund the bet";
  }
  return null;
}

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
  const { escrow } = useWallet();
  const { pubkey, keyFor } = useNostr();
  const { collect, concede, applySettlement, busy } = useTrading();
  const settlement = useSelector((state: RootState) =>
    settlementFor(state.market.settlements, order, take),
  );
  const [contracts, setContracts] = useState<(Contract | null)[]>([]);
  const [claimable, setClaimable] = useState(0);
  const [version, setVersion] = useState(0); // bump to refetch, e.g. after an action

  const mySide = asMaker ? order.side : otherSide(order.side);
  const myStake = asMaker ? order.stake : takerStake(order.stake, order.price);
  const pot = order.stake + takerStake(order.stake, order.price);
  const outcome = !result
    ? "Waiting for the result"
    : result === mySide
      ? "You won"
      : "You lost";
  const action = nextAction(contracts, claimable);
  const settled =
    contracts.length > 0 &&
    contracts.every((c) => c && FINAL.includes(c.status));

  const bothActive =
    contracts.length === 2 && contracts.every((c) => c?.status === "Active");

  useEffect(() => {
    if (!escrow) return;
    const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
    const ids = [match.escrowA, take.escrowB];

    const refresh = async () => {
      const loaded = await Promise.all(ids.map((id) => escrow.get(id)));
      const amounts = await Promise.all(
        ids.map((id) => escrow.claimable(id, key)),
      );
      setContracts(loaded);
      setClaimable(amounts.reduce((sum, amount) => sum + amount, 0));
      // Resolved contracts never change again, so stop asking.
      if (loaded.every((c) => c && FINAL.includes(c.status)))
        clearInterval(timer);
    };

    const timer = setInterval(() => refresh().catch(() => undefined), 15_000);
    refresh().catch(() => undefined);
    return () => clearInterval(timer);
  }, [escrow, keyFor, asMaker, order.id, match.escrowA, take.escrowB, version]);

  return (
    <Card className="flex flex-wrap items-center gap-3 border-l-4 border-l-brand">
      <SideBadge side={mySide}>Your bet: {mySide}</SideBadge>
      <Link
        to={`/market/${market.id}`}
        className="min-w-40 flex-1 font-semibold hover:underline"
      >
        {market.question}
      </Link>
      <span className="text-sm text-slate-500">
        {myStake} sats in · pays {pot} · {outcome}
      </span>
      <span className="text-xs text-slate-400">
        escrows {contracts.map((c) => c?.status ?? "?").join(" / ")}
      </span>
      {bothActive && settlement && settlement.author !== pubkey && (
        <Button
          variant="yes"
          disabled={busy}
          onClick={() =>
            applySettlement(
              { market, order, match, take, result, asMaker },
              settlement,
            ).then(() => setVersion((v) => v + 1))
          }
        >
          Accept concession
        </Button>
      )}
      {bothActive && result && result !== mySide && !settlement && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() =>
            concede({ market, order, match, take, result, asMaker })
          }
        >
          Concede (no oracle needed)
        </Button>
      )}
      {action ? (
        <Button
          disabled={busy}
          onClick={() =>
            collect({ market, order, match, take, result, asMaker }).then(() =>
              setVersion((v) => v + 1),
            )
          }
        >
          {action}
        </Button>
      ) : (
        <span className="text-xs text-slate-400">
          {settled
            ? "Settled"
            : result
              ? "Waiting for the oracle"
              : "Waiting for the result"}
        </span>
      )}
    </Card>
  );
}
