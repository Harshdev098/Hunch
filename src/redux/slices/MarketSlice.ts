import {
  createSelector,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { Event } from "nostr-tools";
import {
  KIND,
  type Attest,
  type Market,
  type Match,
  type Order,
  type Side,
  type Take,
  type Settlement,
} from "../../types";
import type { RootState } from "../store";

interface MarketState {
  markets: Record<string, Market>;
  orders: Record<string, Order>;
  takes: Record<string, Take>;
  matches: Record<string, Match>;
  attests: Record<string, Attest>;
  settlements: Record<string, Settlement>;
}

const initialState: MarketState = {
  markets: {},
  orders: {},
  takes: {},
  matches: {},
  attests: {},
  settlements: {},
};

const marketSlice = createSlice({
  name: "market",
  initialState,
  reducers: {
    ingest: (state, action: PayloadAction<Event>) => {
      const e = action.payload;
      let c: any;
      try {
        c = JSON.parse(e.content);
      } catch {
        return;
      }
      // Events can arrive in any order, so authorship is checked in the selectors below.
      if (e.kind === KIND.market)
        state.markets[c.id] = { ...c, oracle: e.pubkey };
      if (e.kind === KIND.order) state.orders[c.id] = { ...c, maker: e.pubkey };
      if (e.kind === KIND.take)
        state.takes[e.id] = { ...c, id: e.id, taker: e.pubkey };
      if (e.kind === KIND.match)
        state.matches[c.order] = { ...c, author: e.pubkey };
      if (e.kind === KIND.attest)
        state.attests[c.market] = { ...c, author: e.pubkey };
      if (e.kind === KIND.settle)
        state.settlements[c.take] = { ...c, author: e.pubkey };
    },
  },
});

export const { ingest } = marketSlice.actions;
export default marketSlice.reducer;

export interface Bet {
  market: Market;
  order: Order;
  match: Match;
  take: Take;
  result?: Side;
  asMaker: boolean;
}

// An attestation or match only counts if the right pubkey published it.
// Events can arrive in any order, so this is checked when reading, not when ingesting.
export const resultOf = (
  attests: Record<string, Attest>,
  market: Market,
): Side | undefined => {
  const attest = attests[market.id];
  return attest?.author === market.oracle ? attest.outcome : undefined;
};

export const matchFor = (
  matches: Record<string, Match>,
  order: Order,
): Match | undefined => {
  const match = matches[order.id];
  return match?.author === order.maker ? match : undefined;
};

export const selectResult = (state: RootState, market: Market) =>
  resultOf(state.market.attests, market);

// Memoized: only recomputes when the market slice or the pubkey changes.
export const selectBets = createSelector(
  [
    (state: RootState) => state.market,
    (_state: RootState, pubkey: string) => pubkey,
  ],
  ({ markets, orders, takes, matches, attests }, pubkey): Bet[] =>
    Object.values(orders).flatMap((order) => {
      const match = matchFor(matches, order);
      const take = match && takes[match.take];
      const market = markets[order.market];
      if (!match || !take || !market) return [];
      if (order.maker !== pubkey && take.taker !== pubkey) return [];
      return [
        {
          market,
          order,
          match,
          take,
          result: resultOf(attests, market),
          asMaker: order.maker === pubkey,
        },
      ];
    }),
);

// A settlement only counts if one of the two players published it.
export const settlementFor = (
  settlements: Record<string, Settlement>,
  order: Order,
  take: Take,
): Settlement | undefined => {
  const settlement = settlements[take.id];
  return settlement &&
    (settlement.author === order.maker || settlement.author === take.taker)
    ? settlement
    : undefined;
};
