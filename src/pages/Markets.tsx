import { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router";
import { Search } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  inputClass,
  Modal,
  OddsBar,
} from "../components/ui";
import { takerStake, useTrading } from "../hooks/useTrading";
import { relativeTime } from "../lib/format";
import {
  DEFAULT_RULING_WINDOW_SECS,
  RULING_WINDOWS,
  marketPhase,
} from "../lib/lifecycle";
import { matchFor, resultOf } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { CATEGORIES, type Market } from "../types";
import { useNow } from "@/hooks/useNow";

type StatusFilter = "all" | "trading" | "ended";
const DURATIONS = [
  { label: "5 min", minutes: 5 },
  { label: "1 hour", minutes: 60 },
  { label: "1 day", minutes: 24 * 60 },
  { label: "1 week", minutes: 7 * 24 * 60 },
];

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
      className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold transition ${active ? "bg-ink text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
    >
      {children}
    </button>
  );
}

function MarketCard({ market }: { market: Market }) {
  const { orders, matches, attests } = useSelector(
    (state: RootState) => state.market,
  );
  const now = useNow(15_000);
  const result = resultOf(attests, market);
  const phase = marketPhase(market, result, now);
  const open = Object.values(orders).filter(
    (o) => o.market === market.id && !matchFor(matches, o),
  );
  const best = (side: "YES" | "NO") =>
    Math.max(0, ...open.filter((o) => o.side === side).map((o) => o.price));
  const yesPrice = best("YES") || (best("NO") ? 100 - best("NO") : 50);

  return (
    <Link to={`/market/${market.id}`} className="group block">
      <Card className="h-full transition group-hover:-translate-y-0.5 group-hover:shadow-md">
        <div className="mb-2 flex items-center justify-between gap-2">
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
              ? `Ends ${relativeTime(market.resolveAt, now)}`
              : phase === "resolved"
                ? `Resolved ${result}`
                : "Waiting for oracle"}
          </Badge>
        </div>
        <h2 className="mb-4 text-lg font-extrabold leading-snug">
          {market.question}
        </h2>
        <div className="mb-3 grid grid-cols-2 gap-2 text-center text-sm font-bold">
          <span className="rounded-lg bg-yes-soft py-2 text-yes">
            Yes {yesPrice}¢
          </span>
          <span className="rounded-lg bg-no-soft py-2 text-no">
            No {100 - yesPrice}¢
          </span>
        </div>
        <OddsBar yesPrice={yesPrice} />
        <p className="mt-2 text-xs text-slate-500">{open.length} open offers</p>
      </Card>
    </Link>
  );
}

function CreateMarketDialog({ onClose }: { onClose: () => void }) {
  const { createMarket, busy } = useTrading();
  const [question, setQuestion] = useState("");
  const [category, setCategory] = useState("Crypto");
  const [minutes, setMinutes] = useState(60);
  const [rulingSecs, setRulingSecs] = useState(DEFAULT_RULING_WINDOW_SECS);

  const submit = async () => {
    if (await createMarket(question.trim(), minutes, category, rulingSecs))
      onClose();
  };

  return (
    <Modal title="Create a market" onClose={onClose}>
      <div className="grid gap-4">
        <div>
          <label className="mb-1 block text-sm font-semibold">Question</label>
          <input
            className={inputClass}
            maxLength={140}
            placeholder="Will BTC close above $100k on Friday?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold">Category</label>
          <select
            className={inputClass}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold">
            Market ends in
          </label>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <Chip
                key={d.label}
                active={minutes === d.minutes}
                onClick={() => setMinutes(d.minutes)}
              >
                {d.label}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold">
            Time you have to rule after a dispute
          </label>
          <div className="flex flex-wrap gap-2">
            {RULING_WINDOWS.map((w) => (
              <Chip
                key={w.label}
                active={rulingSecs === w.secs}
                onClick={() => setRulingSecs(w.secs)}
              >
                {w.label}
              </Chip>
            ))}
          </div>
        </div>
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          You become the oracle. After the market ends you publish the result
          and rule on bets. If you miss the window, players get their own stakes
          back. Players trust you to be honest, so only create markets you can
          judge fairly.
        </p>
        <Button disabled={busy || question.trim().length < 8} onClick={submit}>
          Publish market
        </Button>
      </div>
    </Modal>
  );
}

export function Markets() {
  const { markets, orders, matches, attests } = useSelector(
    (state: RootState) => state.market,
  );
  const now = useNow(15_000);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [category, setCategory] = useState("All");

  const locked = useMemo(
    () =>
      Object.values(orders)
        .filter((o) => matchFor(matches, o))
        .reduce((sum, o) => sum + o.stake + takerStake(o.stake, o.price), 0),
    [orders, matches],
  );

  const visible = useMemo(
    () =>
      Object.values(markets)
        .filter(
          (m) => category === "All" || (m.category ?? "Other") === category,
        )
        .filter((m) => m.question.toLowerCase().includes(query.toLowerCase()))
        .filter((m) => {
          const trading =
            marketPhase(m, resultOf(attests, m), now) === "trading";
          return (
            status === "all" || (status === "trading" ? trading : !trading)
          );
        })
        .sort((a, b) => b.resolveAt - a.resolveAt),
    [markets, attests, category, query, status, now],
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Markets</h1>
          <p className="text-slate-500">
            {Object.keys(markets).length} markets · {locked.toLocaleString()}{" "}
            sats locked in bets
          </p>
        </div>
        <Button variant="brand" onClick={() => setCreating(true)}>
          Create market
        </Button>
      </div>

      <div className="grid gap-3">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className={`${inputClass} pl-9`}
            placeholder="Search markets"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(["all", "trading", "ended"] as StatusFilter[]).map((value) => (
            <Chip
              key={value}
              active={status === value}
              onClick={() => setStatus(value)}
            >
              {value === "all" ? "All" : value === "trading" ? "Open" : "Ended"}
            </Chip>
          ))}
          <span className="mx-1 w-px shrink-0 bg-slate-300" />
          {["All", ...CATEGORIES].map((name) => (
            <Chip
              key={name}
              active={category === name}
              onClick={() => setCategory(name)}
            >
              {name}
            </Chip>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No markets match">
          Try another filter, or create the first market.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((market) => (
            <MarketCard key={market.id} market={market} />
          ))}
        </div>
      )}
      {creating && <CreateMarketDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
