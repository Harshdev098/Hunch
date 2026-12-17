import { useState } from 'react';
import { useWallet } from '../context/WalletManager';
import { isClosed, takerStake, useTrading } from '../hooks/useTrading';
import type { Market, Side } from '../types';
import { Button, Card, inputClass } from './ui';

export function TradePanel({ market }: { market: Market }) {
  const { escrow, balanceSats } = useWallet();
  const { placeOrder, busy } = useTrading();
  const [side, setSide] = useState<Side>('YES');
  const [price, setPrice] = useState(50);
  const [stake, setStake] = useState(1000);

  const counter = takerStake(stake || 0, price);
  const closed = isClosed(market);
  const tooPoor = stake > balanceSats;

  return (
    <Card>
      <h2 className="mb-3 text-lg font-extrabold">Place an order</h2>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Button variant={side === 'YES' ? 'yes' : 'ghost'} onClick={() => setSide('YES')}>
          Back YES
        </Button>
        <Button variant={side === 'NO' ? 'no' : 'ghost'} onClick={() => setSide('NO')}>
          Back NO
        </Button>
      </div>
      <label className="mb-1 block text-sm font-semibold">
        Your price for {side}: {price}¢ (the market's chance)
      </label>
      <input
        type="range"
        min={1}
        max={99}
        value={price}
        onChange={(e) => setPrice(Number(e.target.value))}
        className="mb-4 w-full accent-amber-500"
      />
      <label className="mb-1 block text-sm font-semibold">Stake (sats)</label>
      <input
        type="number"
        min={10}
        className={`${inputClass} mb-3`}
        value={stake}
        onChange={(e) => setStake(Number(e.target.value))}
      />
      <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
        You lock <b>{stake}</b> sats. A taker locks <b>{counter}</b>. If {side} happens you collect{' '}
        <b>{stake + counter}</b> sats.
      </p>
      <Button
        className="w-full"
        disabled={busy || closed || !escrow || tooPoor || stake < 10}
        onClick={() => placeOrder(market, side, price, stake)}
      >
        {closed ? 'Trading closed' : tooPoor ? 'Not enough sats' : 'Post order'}
      </Button>
    </Card>
  );
}
