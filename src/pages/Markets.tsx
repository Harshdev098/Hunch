import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Button, Card, inputClass, OddsBar } from '../components/ui';
import { isClosed, useTrading } from '../hooks/useTrading';
import { matchFor, selectResult } from '../redux/slices/MarketSlice';
import type { RootState } from '../redux/store';
import type { Market } from '../types';

function timeLeft(resolveAt: number): string {
  const seconds = resolveAt - Date.now() / 1000;
  if (seconds <= 0) return 'resolved or resolving';
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min left`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h left`;
  return `${Math.floor(seconds / 86400)} d left`;
}

function MarketCard({ market }: { market: Market }) {
  const orders = useSelector((state: RootState) => state.market.orders);
  const matches = useSelector((state: RootState) => state.market.matches);
  const result = useSelector((state: RootState) => selectResult(state, market));

  const open = Object.values(orders).filter((o) => o.market === market.id && !matchFor(matches, o));
  const bestYes = Math.max(0, ...open.filter((o) => o.side === 'YES').map((o) => o.price));
  const bestNo = Math.max(0, ...open.filter((o) => o.side === 'NO').map((o) => o.price));
  const yesPrice = bestYes || (bestNo ? 100 - bestNo : 50);

  return (
    <Link to={`/market/${market.id}`} className="block transition hover:-translate-y-0.5">
      <Card className="hover:shadow-md">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-extrabold leading-snug">{market.question}</h2>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
            {result ? `Resolved ${result}` : isClosed(market) ? 'Closed' : timeLeft(market.resolveAt)}
          </span>
        </div>
        <OddsBar yesPrice={yesPrice} />
        <p className="mt-2 text-xs text-slate-500">{open.length} open orders</p>
      </Card>
    </Link>
  );
}

export function Markets() {
  const markets = useSelector((state: RootState) => state.market.markets);
  const { createMarket, busy } = useTrading();
  const [question, setQuestion] = useState('');
  const [hours, setHours] = useState(24);

  const sorted = Object.values(markets).sort((a, b) => b.resolveAt - a.resolveAt);

  const submit = async () => {
    await createMarket(question.trim(), Math.round(hours * 60));
    setQuestion('');
  };

  return (
    <div className="grid gap-4">
      <Card>
        <h2 className="mb-3 text-lg font-extrabold">Create a market</h2>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputClass} min-w-60 flex-1`}
            maxLength={140}
            placeholder="Will BTC close above $100k on Friday?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-slate-600">
            resolves in
            <input
              type="number"
              min={1}
              className={`${inputClass} w-20`}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
            />
            hours
          </label>
          <Button
            variant="brand"
            disabled={busy || question.trim().length < 8 || hours <= 0}
            onClick={submit}
          >
            Create
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          You become the oracle: you decide the result, so only create markets people will trust you on.
        </p>
      </Card>
      {sorted.length === 0 && (
        <p className="py-12 text-center text-slate-500">
          Waiting for markets from the relays… or create the first one above.
        </p>
      )}
      {sorted.map((market) => (
        <MarketCard key={market.id} market={market} />
      ))}
    </div>
  );
}
