import type { Contract, Market, Side } from "../types";

export const DEFAULT_RULING_WINDOW_SECS = 60 * 60;
// The module rejects any ruling window shorter than 10 minutes.
export const RULING_WINDOWS = [
  { label: "1 hour", secs: 60 * 60 },
  { label: "6 hours", secs: 6 * 60 * 60 },
  { label: "24 hours", secs: 24 * 60 * 60 },
];
const TRADING_CLOSES_BEFORE_SECS = 60;
// If the oracle has not reported this long after the market ended, players may settle without a result.
export const ORACLE_GRACE_SECS = 24 * 60 * 60;
const FINAL = ["Released", "Refunded", "Split"];

// Trading stops a minute before the event ends. The oracle can publish the result from that moment on.
// Settling bets still waits for each escrow's own timeout, which is the event end.
export const tradingClosesAt = (market: Market) =>
  market.resolveAt - TRADING_CLOSES_BEFORE_SECS;
export const tradingClosed = (market: Market, now = nowSecs()) =>
  now >= tradingClosesAt(market);

export const nowSecs = () => Math.floor(Date.now() / 1000);
export const rulingWindow = (market: Market) =>
  market.rulingWindowSecs ?? DEFAULT_RULING_WINDOW_SECS;
export const oracleOverdue = (market: Market, now = nowSecs()) =>
  now > market.resolveAt + ORACLE_GRACE_SECS;
export const isFinal = (contract: Contract | null) =>
  contract !== null && FINAL.includes(contract.status);

export type MarketPhase = "trading" | "awaiting_result" | "resolved";

export const marketPhase = (
  market: Market,
  result?: Side,
  now = nowSecs(),
): MarketPhase =>
  result
    ? "resolved"
    : tradingClosed(market, now)
      ? "awaiting_result"
      : "trading";

export type BetPhase =
  | "loading"
  | "awaiting_event"
  | "awaiting_result"
  | "ready"
  | "disputed"
  | "oracle_silent"
  | "claimable"
  | "settled";

interface BetSnapshot {
  market: Market;
  result?: Side;
  contracts: (Contract | null)[]; // [escrow A, escrow B]
  claimable: number; // sats this player can claim right now
}

export function betPhase(
  { market, result, contracts, claimable }: BetSnapshot,
  now = nowSecs(),
): BetPhase {
  if (contracts.length < 2 || contracts.some((c) => c === null))
    return "loading";
  if (claimable > 0) return "claimable";
  if (contracts.every(isFinal)) return "settled";

  const disputed = contracts.filter((c) => c?.status === "Disputed");
  if (disputed.length > 0) {
    return disputed.some((c) => c?.resolveBy !== undefined && now > c.resolveBy)
      ? "oracle_silent"
      : "disputed";
  }

  // The escrows can only be settled once both the market and their own timeouts have passed.
  const unlockAt = Math.max(
    market.resolveAt,
    ...contracts.map((c) => c?.timeout ?? 0),
  );
  if (now < unlockAt) return "awaiting_event";
  if (!result && !oracleOverdue(market, now)) return "awaiting_result";
  return "ready";
}

export const PHASES: Record<BetPhase, { title: string; hint: string }> = {
  loading: {
    title: "Loading",
    hint: "Reading both escrows from the federation.",
  },
  awaiting_event: {
    title: "Waiting for the event",
    hint: "Your stake is locked in escrow. Nothing to do until the market ends.",
  },
  awaiting_result: {
    title: "Waiting for the oracle",
    hint: "The market has ended but the oracle has not published the result yet.",
  },
  ready: {
    title: "Ready to settle",
    hint: "The result is in. The winner presses Settle, which asks the oracle to rule. Then claim your payout. The loser can concede to skip all of this.",
  },
  disputed: {
    title: "Waiting for the oracle’s ruling",
    hint: "The oracle signs its ruling automatically while it has Hunch open. This page updates when it lands.",
  },
  oracle_silent: {
    title: "Oracle missed its deadline",
    hint: "You can now refund the bet and get your own stake back.",
  },
  claimable: {
    title: "Payout ready",
    hint: "The ruling is in. Claim your sats.",
  },
  settled: { title: "Settled", hint: "Both escrows are closed." },
};
