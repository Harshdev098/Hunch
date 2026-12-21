import { formatDateTime } from "../lib/format";
import type { BetPhase } from "../lib/lifecycle";
import type { Market } from "../types";

// How far along the bet is, per phase. Steps before this index are done, this one is current.
const CURRENT_STEP: Record<BetPhase, number> = {
  loading: 0,
  awaiting_event: 1,
  awaiting_result: 2,
  ready: 3,
  disputed: 3,
  oracle_silent: 3,
  claimable: 3,
  settled: 4,
};

export function BetTimeline({
  market,
  phase,
}: {
  market: Market;
  phase: BetPhase;
}) {
  const steps = [
    { title: "Stakes locked", detail: "Both escrows are funded" },
    { title: "Event ends", detail: formatDateTime(market.resolveAt) },
    { title: "Oracle reports", detail: "The result is published" },
    { title: "Settlement", detail: "Oracle rules, winner claims" },
  ];
  const current = CURRENT_STEP[phase];

  return (
    <ol className="grid gap-3 md:grid-cols-4">
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step.title}
            className={`rounded-xl p-3 ring-1 ${done ? "bg-emerald-50 ring-emerald-200" : active ? "bg-white ring-2 ring-brand" : "bg-slate-50 ring-slate-200"}`}
          >
            <p className="text-sm font-bold">
              {done ? "✓ " : ""}
              {step.title}
            </p>
            <p className="text-xs text-slate-500">{step.detail}</p>
          </li>
        );
      })}
    </ol>
  );
}
