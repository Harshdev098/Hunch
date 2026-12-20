import { useCallback, useState } from "react";
import { useSelector } from "react-redux";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";
import {
  DEFAULT_RULING_WINDOW_SECS,
  nowSecs,
  oracleOverdue,
  rulingWindow,
  tradingClosed,
} from "../lib/lifecycle";
import { matchFor, type Bet } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { ruleMarket } from "../services/oracle";
import {
  KIND,
  type Market,
  type Order,
  type Settlement,
  type Side,
  type Take,
} from "../types";
import { xonly } from "../utils/keys";

export const otherSide = (side: Side): Side => (side === "YES" ? "NO" : "YES");
export const takerStake = (stake: number, price: number): number =>
  Math.ceil((stake * (100 - price)) / price);
export const isClosed = (market: Market): boolean => tradingClosed(market);

// The arbiter key is named after who FUNDS the escrow, so the oracle can tell
// the funder's side from the contract alone.
const arbiterFor = (market: Market, funderSide: Side): string =>
  funderSide === "YES" ? market.yesKey : market.noKey;
const secondsLeft = (market: Market): number =>
  Math.max(60, market.resolveAt - nowSecs());
// The federation clock moves in whole minutes, so allow some drift between the market and a contract.
const TIMEOUT_TOLERANCE_SECS = 10 * 60;

export function useTrading() {
  const { escrow, balanceSats } = useWallet();
  const { keyFor, publish } = useNostr();
  const notify = useToast();
  const matches = useSelector((state: RootState) => state.market.matches);
  const [busy, setBusy] = useState(false);

  // Runs an action with busy state and toasts. Resolves to whether it succeeded.
  const run = useCallback(
    async (
      action: () => Promise<void>,
      successMessage: string,
    ): Promise<boolean> => {
      setBusy(true);
      try {
        await action();
        notify(successMessage);
        return true;
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Something went wrong",
          "error",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [notify],
  );

  const requireEscrow = () => {
    if (!escrow) throw new Error("Join a federation first");
    return escrow;
  };

  const requireFunds = (sats: number) => {
    if (balanceSats < sats)
      throw new Error(
        `You need ${sats} sats but have ${balanceSats}. Deposit first.`,
      );
  };

  const createMarket = (
    question: string,
    minutes: number,
    category: string,
    rulingWindowSecs = DEFAULT_RULING_WINDOW_SECS,
  ) =>
    run(async () => {
      const id = crypto.randomUUID().slice(0, 8);
      await publish(
        KIND.market,
        {
          id,
          question,
          category,
          rulingWindowSecs,
          resolveAt: nowSecs() + minutes * 60,
          yesKey: keyFor(`o:${id}:YES`).pub,
          noKey: keyFor(`o:${id}:NO`).pub,
        },
        [["d", id]],
      );
    }, "Market created. You are its oracle.");

  // Posting an order is only an offer: no sats are locked until someone takes it and the maker accepts.
  const placeOrder = (
    market: Market,
    side: Side,
    price: number,
    stake: number,
  ) =>
    run(async () => {
      if (tradingClosed(market))
        throw new Error("Trading on this market has closed");
      if (price < 1 || price > 99)
        throw new Error("Price must be between 1 and 99 cents");
      if (stake < 10) throw new Error("Stake at least 10 sats");
      const id = crypto.randomUUID().slice(0, 8);
      await publish(
        KIND.order,
        {
          id,
          market: market.id,
          side,
          price,
          stake,
          key: keyFor(`order:${id}`).pub,
        },
        [["d", id]],
      );
    }, "Order posted. Nothing is locked until someone takes it.");

  // The taker funds first. The maker verifies that escrow before locking their own.
  const takeOrder = (market: Market, order: Order) =>
    run(async () => {
      if (tradingClosed(market))
        throw new Error("Trading on this market has closed");
      const stake = takerStake(order.stake, order.price);
      requireFunds(stake);
      const key = keyFor(`take:${order.id}`);
      const escrowB = await requireEscrow().create({
        funder: key,
        recipient: order.key,
        arbiter: arbiterFor(market, otherSide(order.side)),
        sats: stake,
        secs: secondsLeft(market),
        resolutionSecs: rulingWindow(market),
      });
      await publish(KIND.take, { order: order.id, key: key.pub, escrowB }, [
        ["p", order.maker],
      ]);
    }, "Funds locked. Waiting for the maker to accept.");

  const acceptTake = (market: Market, order: Order, take: Take) =>
    run(async () => {
      const service = requireEscrow();
      if (matchFor(matches, order))
        throw new Error("This order is already matched");
      requireFunds(order.stake);

      // Never lock our own money against an escrow we have not checked.
      const theirs = await service.get(take.escrowB);
      const problem = !theirs
        ? "The taker escrow was not found"
        : theirs.status !== "Active"
          ? "The taker escrow is not active"
          : xonly(theirs.recipient) !== xonly(order.key)
            ? "The taker escrow pays a different key"
            : xonly(theirs.arbiter) !==
                xonly(arbiterFor(market, otherSide(order.side)))
              ? "The taker escrow uses a different oracle key"
              : theirs.sats < takerStake(order.stake, order.price)
                ? "The taker locked less than the order requires"
                : theirs.fallback !== "Refund" || theirs.arbiterFee !== 0
                  ? "The taker escrow has different dispute terms"
                  : theirs.resolutionPeriod !== rulingWindow(market)
                    ? "The taker escrow has a different oracle ruling window"
                    : Math.abs(theirs.timeout - market.resolveAt) >
                        TIMEOUT_TOLERANCE_SECS
                      ? "The taker escrow unlocks at a different time than the market"
                      : null;
      if (problem) throw new Error(problem);

      const escrowA = await service.create({
        funder: keyFor(`order:${order.id}`),
        recipient: take.key,
        arbiter: arbiterFor(market, order.side),
        sats: order.stake,
        secs: secondsLeft(market),
        resolutionSecs: rulingWindow(market),
      });
      await publish(KIND.match, { order: order.id, take: take.id, escrowA }, [
        ["p", take.taker],
      ]);
    }, "Bet matched. Both stakes are locked.");

  // The maker is the recipient of the taker's escrow, so their Refund signature lets the taker take it back.
  const declineTake = (order: Order, take: Take) =>
    run(async () => {
      const signature = await requireEscrow().signResolution(
        take.escrowB,
        "Refund",
        keyFor(`order:${order.id}`),
      );
      await publish(
        KIND.settle,
        {
          take: take.id,
          signatures: [{ escrow: take.escrowB, outcome: "Refund", signature }],
        },
        [["p", take.taker]],
      );
    }, "Take declined. The taker can recover their stake.");

  const attest = (market: Market, outcome: Side) =>
    run(
      () =>
        publish(KIND.attest, { market: market.id, outcome }, [
          ["d", market.id],
        ]),
      `Result published: ${outcome}`,
    );

  const ruleDisputes = (market: Market, result: Side) =>
    run(async () => {
      const ruled = await ruleMarket(requireEscrow(), keyFor, market, result);
      if (ruled === 0) throw new Error("No disputed bets to rule on yet");
    }, "Rulings submitted");

  // Move each escrow of a bet forward: bring in the oracle, trigger the fallback if it missed its
  // deadline, then claim whatever is in a claim pool.
  const collect = (bet: Bet) =>
    run(async () => {
      const service = requireEscrow();
      const { market, order, match, take, asMaker } = bet;
      const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
      const ids = [match.escrowA, take.escrowB];
      const now = nowSecs();
      // Do not bring the oracle in before it has reported, unless it is hopelessly late.
      const mayEngage = bet.result !== undefined || oracleOverdue(market, now);
      let acted = false;

      for (const id of ids) {
        const contract = await service.get(id);
        if (
          contract?.status === "Active" &&
          now >= contract.timeout &&
          mayEngage
        ) {
          await service.engage(id, key);
          acted = true;
        } else if (
          contract?.status === "Disputed" &&
          contract.resolveBy !== undefined &&
          now > contract.resolveBy
        ) {
          await service.fallback(id, key);
          acted = true;
        }
      }

      for (const id of ids) {
        if ((await service.claimable(id, key)) > 0) {
          await service.claim(id, key);
          acted = true;
        }
      }

      if (!acted)
        throw new Error(
          mayEngage
            ? "Nothing to do yet. The oracle is still ruling."
            : "The oracle has not published the result yet.",
        );
    }, "Done");

  // The loser hands the winner two signatures: release the loser's escrow, refund the winner's.
  // No oracle, no fee, no waiting.
  const concede = ({ order, match, take, asMaker }: Bet) =>
    run(async () => {
      const service = requireEscrow();
      const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
      const mine = asMaker ? match.escrowA : take.escrowB; // I fund this one
      const theirs = asMaker ? take.escrowB : match.escrowA; // they fund this one, I am the recipient
      await publish(
        KIND.settle,
        {
          take: take.id,
          signatures: [
            {
              escrow: mine,
              outcome: "Release",
              signature: await service.signResolution(mine, "Release", key),
            },
            {
              escrow: theirs,
              outcome: "Refund",
              signature: await service.signResolution(theirs, "Refund", key),
            },
          ],
        },
        [["p", asMaker ? take.taker : order.maker]],
      );
    }, "Concession sent. The winner can now collect.");

  // Submit the other player's signatures with our own key.
  const applySettlement = ({ order, asMaker }: Bet, settlement: Settlement) =>
    run(async () => {
      const service = requireEscrow();
      const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
      for (const { escrow: escrowId, signature } of settlement.signatures) {
        if ((await service.get(escrowId))?.status !== "Active") continue; // already resolved
        await service.resolve(escrowId, signature, key);
      }
    }, "Settled");

  return {
    busy,
    createMarket,
    placeOrder,
    takeOrder,
    acceptTake,
    declineTake,
    attest,
    ruleDisputes,
    collect,
    concede,
    applySettlement,
  };
}
