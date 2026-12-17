import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useWallet } from '../context/WalletManager';
import { otherSide, takerStake, useTrading } from '../hooks/useTrading';
import type { Market, Match, Order, Side, Take } from '../types';
import { Button, Card, SideBadge } from './ui';

interface BetRowProps {
  market: Market;
  order: Order;
  match: Match;
  take: Take;
  result?: Side;
  asMaker: boolean;
}

export function BetRow({ market, order, match, take, result, asMaker }: BetRowProps) {
  const { escrow } = useWallet();
  const { collect, busy } = useTrading();
  const [status, setStatus] = useState<string>('checking…');
  const mySide = asMaker ? order.side : otherSide(order.side);
  const myStake = asMaker ? order.stake : takerStake(order.stake, order.price);
  const pot = order.stake + takerStake(order.stake, order.price);

  useEffect(() => {
    if (!escrow) return;
    const poll = () =>
      Promise.all([escrow.get(match.escrowA), escrow.get(take.escrowB)])
        .then(([a, b]) => setStatus(`${a?.status ?? '?'} / ${b?.status ?? '?'}`))
        .catch(() => undefined);
    poll();
    const timer = setInterval(poll, 5000);
    return () => clearInterval(timer);
  }, [escrow, match.escrowA, take.escrowB]);

  const outcome = !result ? 'Waiting for the result' : result === mySide ? 'You won' : 'You lost';

  return (
    <Card className="flex flex-wrap items-center gap-3 border-l-4 border-l-brand">
      <SideBadge side={mySide}>Your bet: {mySide}</SideBadge>
      <Link to={`/market/${market.id}`} className="min-w-40 flex-1 font-semibold hover:underline">
        {market.question}
      </Link>
      <span className="text-sm text-slate-500">
        {myStake} sats in · pays {pot} · {outcome}
      </span>
      <span className="text-xs text-slate-400">escrows {status}</span>
      {result && (
        <Button disabled={busy} onClick={() => collect(order, match, take, asMaker)}>
          {result === mySide ? 'Collect winnings' : 'Collect what is left'}
        </Button>
      )}
    </Card>
  );
}
