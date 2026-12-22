export type Side = "YES" | "NO";
export type Outcome = "Release" | "Refund";

// Nostr event kinds used by the market. Everything is tagged t=hunch.
export const KIND = {
  market: 30910,
  order: 30911,
  take: 9910,
  match: 9911,
  attest: 9912,
  settle: 9913,
} as const;

export interface Market {
  id: string;
  question: string;
  resolveAt: number;
  yesKey: string; // arbiter key for escrows funded by a YES backer
  noKey: string; // arbiter key for escrows funded by a NO backer
  oracle: string; // nostr pubkey of the market creator
  category?: string;
  rulingWindowSecs?: number; // how long the oracle has to rule once brought in
}

export interface Settlement {
  take: string; // id of the take event this settles
  author: string;
  signatures: { escrow: string; outcome: Outcome; signature: string }[];
}

export interface Order {
  id: string;
  market: string;
  side: Side;
  price: number; // cents, probability of the maker's side
  stake: number; // sats the maker locks
  v?: number; // key scheme, see lib/betKeys.ts
  key: string; // the maker's key for receiving the taker's escrow (B)
  maker: string;
}

export interface Take {
  id: string;
  order: string;
  v?: number;
  key: string; // the taker's key for receiving the maker's escrow (A)
  escrowB: string;
  taker: string;
}

export interface Match {
  order: string;
  take: string;
  escrowA: string;
  author: string;
}

export interface Attest {
  market: string;
  outcome: Side;
  author: string;
}

export interface Contract {
  id: string;
  status: string;
  funder: string;
  recipient: string;
  arbiter: string;
  sats: number;
  timeout: number;
  resolveBy?: number; // only set while the contract is Disputed
  resolutionPeriod: number; // seconds the oracle has to rule after being brought in
  fallback: string; // what happens if the oracle stays silent
  arbiterFee: number; // sats
}

export interface Key {
  sk: Uint8Array;
  pub: string;
}

export const CATEGORIES = [
  "Crypto",
  "Sports",
  "Politics",
  "Finance",
  "Technology",
  "Culture",
  "Weather",
  "Other",
];
