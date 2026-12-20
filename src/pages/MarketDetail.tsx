import { useSelector } from "react-redux";
import { Link, useParams } from "react-router";
import { BetRow } from "../components/BetRow";
import { OraclePanel } from "../components/OraclePanel";
import { TradePanel } from "../components/TradePanel";
import { Button, Card, OddsBar, SideBadge } from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import {
  isClosed,
  otherSide,
  takerStake,
  useTrading,
} from "../hooks/useTrading";
import { matchFor, resultOf, settlementFor } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import type { Order, Side } from "../types";

export function MarketDetail() {
  const { id } = useParams();
  const { pubkey } = useNostr();
  const { escrow } = useWallet();
  const { takeOrder, acceptTake, declineTake, applySettlement, busy } =
    useTrading();
  const state = useSelector((s: RootState) => s.market);
  const market = id ? state.markets[id] : undefined;
  const result = market ? resultOf(state.attests, market) : undefined;
  const matched = (order: Order) => matchFor(state.matches, order);

  if (!market) {
    return (
      <p className="py-16 text-center text-slate-500">
        Looking for this market on the relays…{" "}
        <Link to="/" className="underline">
          Back to markets
        </Link>
      </p>
    );
  }

  const orders = Object.values(state.orders).filter(
    (o) => o.market === market.id,
  );
  const open = orders.filter((o) => !matched(o));
  const byPrice = (side: Side) =>
    open.filter((o) => o.side === side).sort((a, b) => b.price - a.price);
  const bestYes = byPrice("YES")[0]?.price ?? 0;
  const bestNo = byPrice("NO")[0]?.price ?? 0;
  const yesPrice = bestYes || (bestNo ? 100 - bestNo : 50);
  const closed = isClosed(market);

  const renderOrder = (order: Order) => {
    const mine = order.maker === pubkey;
    const counter = takerStake(order.stake, order.price);
    const orderTakes = Object.values(state.takes).filter(
      (t) => t.order === order.id,
    );
    const pending = orderTakes.filter(
      (t) => !settlementFor(state.settlements, order, t),
    );
    const myTake = orderTakes.find((t) => t.taker === pubkey);
    const declineSettlement = myTake
      ? settlementFor(state.settlements, order, myTake)
      : undefined;
    const declined = declineSettlement?.author === order.maker;

    return (
      <li
        key={order.id}
        className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-2 text-sm"
      >
        <SideBadge side={order.side}>{order.price}¢</SideBadge>
        <span className="flex-1 text-slate-600">
          {order.stake} vs {counter} sats
        </span>
        {!mine && !result && !myTake && (
          <Button
            variant="ghost"
            disabled={busy || closed || !escrow}
            onClick={() => takeOrder(market, order)}
          >
            Take {otherSide(order.side)} · {counter}
          </Button>
        )}
        {myTake && !declined && (
          <span className="text-xs text-slate-400">
            your take · waiting for the maker
          </span>
        )}
        // {myTake && declined && declineSettlement && (
        //   <Button
        //     variant="brand"
        //     disabled={busy}
        //     onClick={() => applySettlement(order, declineSettlement, false)}
        //   >
        //     Declined: recover {counter} sats
        //   </Button>
        // )}
        {mine &&
          pending.map((take) => (
            <span key={take.id} className="flex gap-2">
              <Button
                variant="brand"
                disabled={busy}
                onClick={() => acceptTake(market, order, take)}
              >
                Accept take
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => declineTake(order, take)}
              >
                Decline
              </Button>
            </span>
          ))}
        {mine && pending.length === 0 && (
          <span className="text-xs text-slate-400">
            your order · no taker yet
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      <Card>
        <Link
          to="/"
          className="text-xs font-semibold text-slate-500 hover:underline"
        >
          ← All markets
        </Link>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
          {market.question}
        </h1>
        <p className="mb-4 mt-1 text-sm text-slate-500">
          Resolves {new Date(market.resolveAt * 1000).toLocaleString()}
          {result ? ` · resolved ${result}` : closed ? " · trading closed" : ""}
        </p>
        <OddsBar yesPrice={yesPrice} />
      </Card>

      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-4">
          <Card>
            <h2 className="mb-1 text-lg font-extrabold">Order book</h2>
            {open.length === 0 && (
              <p className="text-sm text-slate-500">
                No open orders. Post the first one.
              </p>
            )}
            <ul>{[...byPrice("YES"), ...byPrice("NO")].map(renderOrder)}</ul>
          </Card>
          {orders.map((order) => {
            const match = matched(order);
            const take = match ? state.takes[match.take] : undefined;
            if (
              !match ||
              !take ||
              (order.maker !== pubkey && take.taker !== pubkey)
            )
              return null;
            return (
              <BetRow
                key={order.id}
                market={market}
                order={order}
                match={match}
                take={take}
                result={result}
                asMaker={order.maker === pubkey}
              />
            );
          })}
          {market.oracle === pubkey && (
            <OraclePanel market={market} result={result} />
          )}
        </div>
        {!result && <TradePanel market={market} />}
      </div>
    </div>
  );
}
