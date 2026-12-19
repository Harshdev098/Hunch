import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { otherSide, takerStake, useTrading } from "../hooks/useTrading";
import type { Market, Match, Order, Side, Take } from "../types";
import { Button, Card, SideBadge } from "./ui";

const FINAL = ["Released", "Refunded", "Split"];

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
  const { keyFor } = useNostr();
  const { collect, busy } = useTrading();
  const [status, setStatus] = useState("checking…");
  const [claimable, setClaimable] = useState(0);
  const [version, setVersion] = useState(0); // bump to refetch, e.g. after Collect

  const mySide = asMaker ? order.side : otherSide(order.side);
  const myStake = asMaker ? order.stake : takerStake(order.stake, order.price);
  const pot = order.stake + takerStake(order.stake, order.price);
  const outcome = !result
    ? "Waiting for the result"
    : result === mySide
      ? "You won"
      : "You lost";

  useEffect(() => {
    if (!escrow) return;
    const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
    const ids = [match.escrowA, take.escrowB];

    const refresh = async () => {
      const contracts = await Promise.all(ids.map((id) => escrow.get(id)));
      const amounts = await Promise.all(
        ids.map((id) => escrow.claimable(id, key)),
      );
      setStatus(contracts.map((c) => c?.status ?? "?").join(" / "));
      setClaimable(amounts.reduce((sum, amount) => sum + amount, 0));
      // Resolved contracts never change again, so stop asking.
      if (contracts.every((c) => c && FINAL.includes(c.status)))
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
      <span className="text-xs text-slate-400">escrows {status}</span>
      {result && (
        <Button
          disabled={busy}
          onClick={() =>
            collect(order, match, take, asMaker).then(() =>
              setVersion((v) => v + 1),
            )
          }
        >
          {claimable > 0
            ? `Claim ${claimable} sats`
            : result === mySide
              ? "Collect winnings"
              : "Collect what is left"}
        </Button>
      )}
    </Card>
  );
}
