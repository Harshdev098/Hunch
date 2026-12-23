import { useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router";
import { npubEncode } from "nostr-tools/nip19";
import { BetRow } from "../components/BetRow";
import { OraclePanel } from "../components/OraclePanel";
import { ReviewDialog } from "../components/ReviewDialog";
import { TradePanel } from "../components/TradePanel";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  OddsBar,
  SideBadge,
  Skeleton,
} from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { otherSide, takerStake, useTrading } from "../hooks/useTrading";
import { formatDateTime, formatDuration, relativeTime } from "../lib/format";
import { marketPhase, rulingWindow } from "../lib/lifecycle";
import {
  matchFor,
  resultOf,
  selectBets,
  settlementFor,
} from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import type { Order, Side, Take } from "../types";
import { useNow } from "../hooks/useNow";

interface Review {
  order: Order;
  take?: Take; // set when the maker is accepting a take
}

export function MarketDetail() {
  const { id } = useParams();
  const { pubkey } = useNostr();
  const { escrow } = useWallet();
  const { recoverDeclined } = useTrading();
  const { takeOrder, acceptTake, declineTake, busy } = useTrading();
  const state = useSelector((s: RootState) => s.market);
  const bets = useSelector((s: RootState) => selectBets(s, pubkey ?? ""));
  const [review, setReview] = useState<Review | null>(null);
  const now = useNow();
  const market = id ? state.markets[id] : undefined;

  if (!market)
    return (
      <div className="grid gap-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-64" />
      </div>
    );

  const result = resultOf(state.attests, market);
  const phase = marketPhase(market, result, now);
  const orders = Object.values(state.orders).filter(
    (o) => o.market === market.id,
  );
  const open = orders.filter((o) => !matchFor(state.matches, o));
  const book = (side: Side) =>
    open.filter((o) => o.side === side).sort((a, b) => b.price - a.price);
  const bestYes = book("YES")[0]?.price ?? 0;
  const bestNo = book("NO")[0]?.price ?? 0;
  const yesPrice = bestYes || (bestNo ? 100 - bestNo : 50);
  const myBets = bets.filter((bet) => bet.market.id === market.id);

  const confirm = async () => {
    if (!review) return;
    const ok = review.take
      ? await acceptTake(market, review.order, review.take)
      : await takeOrder(market, review.order);
    if (ok) setReview(null);
  };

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
    const mySettlement = myTake
      ? settlementFor(state.settlements, order, myTake)
      : undefined;
    const declined = mySettlement?.author === order.maker;

    return (
      <li
        key={order.id}
        className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-2.5 text-sm first:border-t-0"
      >
        <SideBadge side={order.side}>{order.price}¢</SideBadge>
        <span className="flex-1 text-slate-600">
          {order.stake} vs {counter} sats
        </span>
        {!mine && !myTake && phase === "trading" && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!escrow}
            onClick={() => setReview({ order })}
          >
            Take {otherSide(order.side)} · {counter}
          </Button>
        )}
        {myTake && !declined && (
          <Badge tone="amber">your take · waiting for the maker</Badge>
        )}
        {myTake && declined && mySettlement && (
          <Button
            size="sm"
            variant="brand"
            disabled={busy}
            onClick={() => recoverDeclined(order, myTake, mySettlement)}
          >
            Declined: recover {counter} sats
          </Button>
        )}{" "}
        {mine &&
          pending.map((take) => (
            <span key={take.id} className="flex gap-2">
              <Button
                size="sm"
                variant="brand"
                onClick={() => setReview({ order, take })}
              >
                Accept take
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => declineTake(order, take)}
              >
                Decline
              </Button>
            </span>
          ))}
        {mine && pending.length === 0 && <Badge>your offer</Badge>}
      </li>
    );
  };

  const reviewing = review && {
    stake: review.take
      ? review.order.stake
      : takerStake(review.order.stake, review.order.price),
    counterStake: review.take
      ? takerStake(review.order.stake, review.order.price)
      : review.order.stake,
    mySide: review.take ? review.order.side : otherSide(review.order.side),
  };

  return (
    <div className="grid gap-6">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="indigo">{market.category ?? "Other"}</Badge>
          <Badge
            tone={
              phase === "trading"
                ? "green"
                : phase === "resolved"
                  ? "slate"
                  : "amber"
            }
          >
            {phase === "trading"
              ? "Trading open"
              : phase === "awaiting_result"
                ? "Waiting for the oracle"
                : `Resolved ${result}`}
          </Badge>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          {market.question}
        </h1>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            [
              "Event ends",
              `${formatDateTime(market.resolveAt)} (${relativeTime(market.resolveAt, now)})`,
            ],
            [
              "Oracle",
              market.oracle === pubkey
                ? "You"
                : `${npubEncode(market.oracle).slice(0, 14)}…`,
            ],
            ["Oracle ruling window", formatDuration(rulingWindow(market))],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="text-sm font-semibold">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-sm font-bold">
            <span className="text-yes">YES {yesPrice}%</span>
            <span className="text-no">NO {100 - yesPrice}%</span>
          </div>
          <OddsBar yesPrice={yesPrice} />
        </div>
      </Card>

      {phase === "awaiting_result" && (
        <Card className="bg-amber-50 text-sm ring-amber-200">
          {now < market.resolveAt
            ? `Trading has closed. The oracle can publish the result now, and bets can be settled once the event ends ${relativeTime(market.resolveAt, now)}.`
            : "The event has ended. Bets can be settled as soon as the oracle publishes the result."}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-6 lg:col-start-1 lg:row-start-1">
          <Card>
            <h2 className="mb-2 text-lg font-extrabold">Open offers</h2>
            {open.length === 0 ? (
              <EmptyState title="No open offers">
                Be the first to offer a bet on this market.
              </EmptyState>
            ) : (
              <ul>{[...book("YES"), ...book("NO")].map(renderOrder)}</ul>
            )}
          </Card>
          {myBets.length > 0 && (
            <div className="grid gap-3">
              <h2 className="text-lg font-extrabold">Your bets here</h2>
              {myBets.map((bet) => (
                <BetRow key={bet.order.id} {...bet} />
              ))}
            </div>
          )}
          {market.oracle === pubkey && (
            <OraclePanel market={market} result={result} />
          )}
          <p className="text-xs text-slate-400">
            <Link to="/" className="underline">
              All markets
            </Link>
          </p>
        </div>
        {phase === "trading" && (
          <aside className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-20 lg:self-start">
            <TradePanel market={market} />
          </aside>
        )}
      </div>

      {review && reviewing && (
        <ReviewDialog
          market={market}
          busy={busy}
          onConfirm={confirm}
          onClose={() => setReview(null)}
          {...reviewing}
        />
      )}
    </div>
  );
}
