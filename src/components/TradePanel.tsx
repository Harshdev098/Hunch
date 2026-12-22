import { useState } from "react";
import { useWallet } from "../context/WalletManager";
import { takerStake, useTrading } from "../hooks/useTrading";
import { tradingClosed } from "../lib/lifecycle";
import type { Market, Side } from "../types";
import { Button, Card, inputClass } from "./ui";
import { useNow } from "@/hooks/useNow";

const QUICK_STAKES = [500, 1000, 5000];

export function TradePanel({ market }: { market: Market }) {
  const { escrow, balanceSats } = useWallet();
  const { placeOrder, busy } = useTrading();
  const now = useNow();
  const [side, setSide] = useState<Side>("YES");
  const [price, setPrice] = useState(50);
  const [stake, setStake] = useState(1000);

  const counter = takerStake(stake || 0, price);
  const closed = tradingClosed(market, now);

  return (
    <Card className="grid gap-4">
      <div>
        <h2 className="text-lg font-extrabold">Offer a bet</h2>
        <p className="text-sm text-slate-500">
          Posting an offer locks nothing. Your sats only lock when someone takes
          it and you accept.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant={side === "YES" ? "yes" : "ghost"}
          onClick={() => setSide("YES")}
        >
          Back YES
        </Button>
        <Button
          variant={side === "NO" ? "no" : "ghost"}
          onClick={() => setSide("NO")}
        >
          Back NO
        </Button>
      </div>
      <div>
        <label className="mb-1 flex justify-between text-sm font-semibold">
          <span>Chance you give {side}</span>
          <span>{price}%</span>
        </label>
        <input
          type="range"
          min={1}
          max={99}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          className="w-full accent-indigo-600"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-semibold">
          Your stake (sats)
        </label>
        <input
          type="number"
          min={10}
          className={inputClass}
          value={stake}
          onChange={(e) => setStake(Number(e.target.value))}
        />
        <div className="mt-2 flex gap-2">
          {QUICK_STAKES.map((amount) => (
            <Button
              key={amount}
              size="sm"
              variant="ghost"
              onClick={() => setStake(amount)}
            >
              {amount.toLocaleString()}
            </Button>
          ))}
        </div>
      </div>
      <dl className="grid gap-1 rounded-xl bg-slate-50 p-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-500">You stake</dt>
          <dd className="font-semibold">{stake} sats</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">A taker stakes</dt>
          <dd className="font-semibold">{counter} sats</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">You win if {side} happens</dt>
          <dd className="font-semibold">{stake + counter} sats</dd>
        </div>
      </dl>
      <Button
        disabled={
          busy || closed || !escrow || stake < 10 || stake > balanceSats
        }
        onClick={() => placeOrder(market, side, price, stake)}
      >
        {closed
          ? "Trading closed"
          : stake > balanceSats
            ? "Not enough sats, deposit first"
            : "Post offer"}
      </Button>
    </Card>
  );
}
