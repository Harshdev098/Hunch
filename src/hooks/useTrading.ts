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
import { KEY_SCHEME, escrowKeys, playerKeys } from "../lib/betKeys";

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
      // Only the key that will receive the taker's escrow is published. The funding key stays private.
      const { recv } = playerKeys(keyFor, "order", id, KEY_SCHEME);
      await publish(
        KIND.order,
        {
          id,
          v: KEY_SCHEME,
          market: market.id,
          side,
          price,
          stake,
          key: recv.pub,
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
      const keys = playerKeys(keyFor, "take", order.id, KEY_SCHEME);
      const escrowB = await requireEscrow().create({
        funder: keys.fund,
        recipient: order.key,
        arbiter: arbiterFor(market, otherSide(order.side)),
        sats: stake,
        secs: secondsLeft(market),
        resolutionSecs: rulingWindow(market),
      });
      await publish(
        KIND.take,
        { order: order.id, v: KEY_SCHEME, key: keys.recv.pub, escrowB },
        [["p", order.maker]],
      );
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
        funder: playerKeys(keyFor, "order", order.id, order.v).fund,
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
      const { recv } = playerKeys(keyFor, "order", order.id, order.v);
      const signature = await requireEscrow().signResolution(
        take.escrowB,
        "Refund",
        recv,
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
      const { market, match, take } = bet;
      const keys = escrowKeys(keyFor, bet);
      const escrows = [
        { id: match.escrowA, key: keys.a },
        { id: take.escrowB, key: keys.b },
      ];
      const now = nowSecs();
      // Do not bring the oracle in before it has reported, unless it is hopelessly late.
      const mayEngage = bet.result !== undefined || oracleOverdue(market, now);
      let acted = false;

      for (const { id, key } of escrows) {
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

      for (const { id, key } of escrows) {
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
  // The loser hands the winner two signatures: release the loser's escrow, refund the winner's.
  const concede = (bet: Bet) =>
    run(async () => {
      const service = requireEscrow();
      const { order, match, take, asMaker } = bet;
      const keys = escrowKeys(keyFor, bet);
      // I fund one escrow and am paid from the other. A funder signs Release, a recipient signs Refund.
      const mine = asMaker
        ? { id: match.escrowA, key: keys.a }
        : { id: take.escrowB, key: keys.b };
      const theirs = asMaker
        ? { id: take.escrowB, key: keys.b }
        : { id: match.escrowA, key: keys.a };
      await publish(
        KIND.settle,
        {
          take: take.id,
          signatures: [
            {
              escrow: mine.id,
              outcome: "Release",
              signature: await service.signResolution(
                mine.id,
                "Release",
                mine.key,
              ),
            },
            {
              escrow: theirs.id,
              outcome: "Refund",
              signature: await service.signResolution(
                theirs.id,
                "Refund",
                theirs.key,
              ),
            },
          ],
        },
        [["p", asMaker ? take.taker : order.maker]],
      );
    }, "Concession sent. The winner can now collect.");

  // Submit the other player's signatures, each with our key for that escrow.
  const applySettlement = (bet: Bet, settlement: Settlement) =>
    run(async () => {
      const service = requireEscrow();
      const keys = escrowKeys(keyFor, bet);
      for (const { escrow: escrowId, signature } of settlement.signatures) {
        if ((await service.get(escrowId))?.status !== "Active") continue; // already resolved
        await service.resolve(
          escrowId,
          signature,
          escrowId === bet.match.escrowA ? keys.a : keys.b,
        );
      }
    }, "Settled");

  // A declined taker takes their stake back with the maker's Refund signature.
  const recoverDeclined = (order: Order, take: Take, settlement: Settlement) =>
    run(async () => {
      const service = requireEscrow();
      const { fund } = playerKeys(keyFor, "take", order.id, take.v);
      for (const { escrow: escrowId, signature } of settlement.signatures) {
        if ((await service.get(escrowId))?.status === "Active")
          await service.resolve(escrowId, signature, fund);
      }
    }, "Stake recovered");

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
    recoverDeclined,
  };
}
