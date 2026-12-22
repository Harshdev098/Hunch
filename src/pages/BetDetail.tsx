import { useSelector } from "react-redux";
import { Link, useParams } from "react-router";
import { BetActions } from "../components/BetActions";
import { BetTimeline } from "../components/BetTimeline";
import { EscrowCard } from "../components/EscrowCard";
import { Card, SideBadge } from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useBetEscrows } from "../hooks/useBetEscrows";
import { otherSide, takerStake } from "../hooks/useTrading";
import { PHASES, betPhase } from "../lib/lifecycle";
import { selectBets } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { useNow } from "@/hooks/useNow";

export function BetDetail() {
  const { orderId } = useParams();
  const { pubkey, keyFor } = useNostr();
  const bets = useSelector((state: RootState) =>
    selectBets(state, pubkey ?? ""),
  );
  const bet = bets.find((b) => b.order.id === orderId);

  if (!bet) {
    return (
      <p className="py-16 text-center text-slate-500">
        Bet not found.{" "}
        <Link to="/bets" className="underline">
          Back to my bets
        </Link>
      </p>
    );
  }
  return (
    <BetView
      bet={bet}
      myPub={
        keyFor(bet.asMaker ? `order:${bet.order.id}` : `take:${bet.order.id}`)
          .pub
      }
    />
  );
}

function BetView({
  bet,
  myPub,
}: {
  bet: NonNullable<ReturnType<typeof selectBets>[number]>;
  myPub: string;
}) {
  const { market, order, result, asMaker } = bet;
  const { contracts, pools, claimable, refresh } = useBetEscrows(bet);
  const now = useNow();
  const phase = betPhase({ market, result, contracts, claimable }, now);
  const mySide = asMaker ? order.side : otherSide(order.side);
  const myStake = asMaker ? order.stake : takerStake(order.stake, order.price);
  const pot = order.stake + takerStake(order.stake, order.price);
  const bothActive =
    contracts.length === 2 && contracts.every((c) => c?.status === "Active");

  return (
    <div className="grid gap-5">
      <Card>
        <Link
          to={`/market/${market.id}`}
          className="text-xs font-semibold text-slate-500 hover:underline"
        >
          ← {market.question}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <SideBadge side={mySide}>You back {mySide}</SideBadge>
          <span className="text-sm text-slate-500">
            You stake {myStake} sats · the pot is {pot} sats · you win{" "}
            {pot - myStake} more if you are right
          </span>
        </div>
      </Card>

      <BetTimeline market={market} phase={phase} />

      <Card className="flex flex-wrap items-center justify-between gap-3 bg-brand-soft ring-brand/20">
        <div>
          <h2 className="font-extrabold">{PHASES[phase].title}</h2>
          <p className="text-sm text-slate-600">{PHASES[phase].hint}</p>
        </div>
        <BetActions
          bet={bet}
          phase={phase}
          claimable={claimable}
          bothActive={bothActive}
          onDone={refresh}
        />
      </Card>

      <div>
        <h2 className="text-lg font-extrabold">
          The two escrows behind this bet
        </h2>
        <p className="mb-3 text-sm text-slate-500">
          Each player locks a stake in one escrow and the other player is paid
          from it. The market's oracle is the judge of both.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <EscrowCard
            label="Escrow A"
            contract={contracts[0] ?? null}
            pool={pools[0] ?? null}
            youFund={asMaker}
            myPub={myPub}
          />
          <EscrowCard
            label="Escrow B"
            contract={contracts[1] ?? null}
            pool={pools[1] ?? null}
            youFund={!asMaker}
            myPub={myPub}
          />
        </div>
      </div>
    </div>
  );
}
