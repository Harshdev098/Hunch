import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router";
import { Button, Card, inputClass, OddsBar } from "../components/ui";
import { isClosed, useTrading, takerStake } from "../hooks/useTrading";
import { matchFor, selectResult, resultOf } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { CATEGORIES, type Market } from "../types";

function timeLeft(resolveAt: number): string {
  const seconds = resolveAt - Date.now() / 1000;
  if (seconds <= 0) return "resolved or resolving";
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min left`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h left`;
  return `${Math.floor(seconds / 86400)} d left`;
}

function MarketCard({ market }: { market: Market }) {
  const orders = useSelector((state: RootState) => state.market.orders);
  const matches = useSelector((state: RootState) => state.market.matches);
  const result = useSelector((state: RootState) => selectResult(state, market));

  const open = Object.values(orders).filter(
    (o) => o.market === market.id && !matchFor(matches, o),
  );
  const bestYes = Math.max(
    0,
    ...open.filter((o) => o.side === "YES").map((o) => o.price),
  );
  const bestNo = Math.max(
    0,
    ...open.filter((o) => o.side === "NO").map((o) => o.price),
  );
  const yesPrice = bestYes || (bestNo ? 100 - bestNo : 50);

  return (
    <Link
      to={`/market/${market.id}`}
      className="block transition hover:-translate-y-0.5"
    >
      <Card className="hover:shadow-md">
        <div className="mb-3 flex items-start justify-between gap-3">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">
            {market.category ?? "Other"}
          </span>
          <h2 className="text-lg font-extrabold leading-snug">
            {market.question}
          </h2>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
            {result
              ? `Resolved ${result}`
              : isClosed(market)
                ? "Closed"
                : timeLeft(market.resolveAt)}
          </span>
        </div>
        <OddsBar yesPrice={yesPrice} />
        <p className="mt-2 text-xs text-slate-500">{open.length} open orders</p>
      </Card>
    </Link>
  );
}

type StatusFilter = "all" | "open" | "closed";

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold transition ${
        active
          ? "bg-ink text-white"
          : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

export function Markets() {
  const { markets, orders, matches, attests } = useSelector(
    (state: RootState) => state.market,
  );
  const { createMarket, busy } = useTrading();
  const [creating, setCreating] = useState(false);
  const [question, setQuestion] = useState("");
  const [hours, setHours] = useState(24);
  const [category, setCategory] = useState("Crypto");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("All");

  const stats = useMemo(() => {
    const all = Object.values(orders);
    const matched = all.filter((order) => matchFor(matches, order));
    return {
      open: all.length - matched.length,
      locked: matched.reduce(
        (sum, order) =>
          sum + order.stake + takerStake(order.stake, order.price),
        0,
      ),
    };
  }, [orders, matches]);

  const visible = useMemo(
    () =>
      Object.values(markets)
        .filter(
          (m) =>
            categoryFilter === "All" ||
            (m.category ?? "Other") === categoryFilter,
        )
        .filter((m) => m.question.toLowerCase().includes(query.toLowerCase()))
        .filter((m) => {
          const done = isClosed(m) || resultOf(attests, m) !== undefined;
          return status === "all" || (status === "closed" ? done : !done);
        })
        .sort((a, b) => b.resolveAt - a.resolveAt),
    [markets, attests, categoryFilter, query, status],
  );

  const submit = async () => {
    await createMarket(question.trim(), Math.round(hours * 60), category);
    setQuestion("");
    setCreating(false);
  };

  return (
    <div className="grid gap-5">
      <section className="rounded-3xl bg-gradient-to-br from-ink to-slate-700 p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Bet on what happens next.
            </h1>
            <p className="mt-1 max-w-md text-slate-300">
              Peer-to-peer markets paid in ecash. Every bet waits in escrow
              until the oracle rules.
            </p>
          </div>
          <Button variant="brand" onClick={() => setCreating((v) => !v)}>
            {creating ? "Cancel" : "Create market"}
          </Button>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            ["Markets", Object.keys(markets).length],
            ["Open orders", stats.open],
            ["Locked in bets", `${stats.locked.toLocaleString()} sats`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-white/10 px-2 py-3">
              <dt className="text-xs text-slate-300">{label}</dt>
              <dd className="text-lg font-extrabold sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {creating && (
        <Card className="grid gap-3">
          <input
            className={inputClass}
            maxLength={140}
            placeholder="Will BTC close above $100k on Friday?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              className={`${inputClass} w-auto`}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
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
              className="ml-auto"
              disabled={busy || question.trim().length < 8 || hours <= 0}
              onClick={submit}
            >
              Publish market
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            You become the oracle. You decide the result, so only create markets
            people will trust you on.
          </p>
        </Card>
      )}

      <div className="grid gap-3">
        <input
          className={inputClass}
          placeholder="Search markets…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(["all", "open", "closed"] as StatusFilter[]).map((value) => (
            <Chip
              key={value}
              active={status === value}
              onClick={() => setStatus(value)}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </Chip>
          ))}
          <span className="mx-1 w-px shrink-0 bg-slate-300" />
          {["All", ...CATEGORIES].map((name) => (
            <Chip
              key={name}
              active={categoryFilter === name}
              onClick={() => setCategoryFilter(name)}
            >
              {name}
            </Chip>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-500">
          No markets match. Try another filter, or create one.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((market: any) => (
            <MarketCard key={market.id} market={market} />
          ))}
        </div>
      )}
    </div>
  );
}
