import { useCallback, useState } from "react";
import { useSelector } from "react-redux";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";
import type { RootState } from "../redux/store";
import {
  KIND,
  type Market,
  type Match,
  type Order,
  type Side,
  type Take,
  type Settlement,
} from "../types";
import { xonly } from "../utils/keys";

export const otherSide = (side: Side): Side => (side === "YES" ? "NO" : "YES");
export const takerStake = (stake: number, price: number): number =>
  Math.ceil((stake * (100 - price)) / price);
export const isClosed = (market: Market): boolean =>
  Date.now() / 1000 >= market.resolveAt - 60;

// The arbiter key is named after who FUNDS the escrow, so the oracle can tell
// the funder's side from the contract alone.
const arbiterFor = (market: Market, funderSide: Side): string =>
  funderSide === "YES" ? market.yesKey : market.noKey;
const secondsLeft = (market: Market): number =>
  Math.max(60, Math.floor(market.resolveAt - Date.now() / 1000));

export function useTrading() {
  const { escrow } = useWallet();
  const { keyFor, publish } = useNostr();
  const notify = useToast();
  const matches = useSelector((state: RootState) => state.market.matches);
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: () => Promise<void>, successMessage: string) => {
      setBusy(true);
      try {
        await action();
        notify(successMessage);
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Something went wrong",
          "error",
        );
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

  const createMarket = (question: string, minutes: number, category: string) =>
    run(async () => {
      const id = crypto.randomUUID().slice(0, 8);
      await publish(
        KIND.market,
        {
          id,
          question,
          category,
          resolveAt: Math.floor(Date.now() / 1000) + minutes * 60,
          yesKey: keyFor(`o:${id}:YES`).pub,
          noKey: keyFor(`o:${id}:NO`).pub,
        },
        [["d", id]],
      );
    }, "Market created. You are its oracle.");

  const placeOrder = (
    market: Market,
    side: Side,
    price: number,
    stake: number,
  ) =>
    run(async () => {
      if (isClosed(market))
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
    }, "Order posted");

  // The taker funds first. The maker verifies that escrow before locking their own.
  const takeOrder = (market: Market, order: Order) =>
    run(async () => {
      if (isClosed(market))
        throw new Error("Trading on this market has closed");
      const key = keyFor(`take:${order.id}`);
      const escrowB = await requireEscrow().create({
        funder: key,
        recipient: order.key,
        arbiter: arbiterFor(market, otherSide(order.side)),
        sats: takerStake(order.stake, order.price),
        secs: secondsLeft(market),
      });
      await publish(KIND.take, { order: order.id, key: key.pub, escrowB }, [
        ["p", order.maker],
      ]);
    }, "Funds locked. Waiting for the maker to accept.");

  const acceptTake = (market: Market, order: Order, take: Take) =>
    run(async () => {
      const service = requireEscrow();
      if (matches[order.id]) throw new Error("This order is already matched");
      const theirs = await service.get(take.escrowB);
      const matchesOrder =
        theirs &&
        xonly(theirs.recipient) === xonly(order.key) &&
        xonly(theirs.arbiter) ===
          xonly(arbiterFor(market, otherSide(order.side))) &&
        theirs.status === "Active" &&
        theirs.sats >= takerStake(order.stake, order.price);
      if (!matchesOrder)
        throw new Error("The taker escrow does not match this order");
      const escrowA = await service.create({
        funder: keyFor(`order:${order.id}`),
        recipient: take.key,
        arbiter: arbiterFor(market, order.side),
        sats: order.stake,
        secs: secondsLeft(market),
      });
      await publish(KIND.match, { order: order.id, take: take.id, escrowA }, [
        ["p", take.taker],
      ]);
    }, "Bet matched. Both sides are locked.");

  const attest = (market: Market, outcome: Side) =>
    run(
      () =>
        publish(KIND.attest, { market: market.id, outcome }, [
          ["d", market.id],
        ]),
      `Result published: ${outcome}`,
    );

  // Oracle: rule on every disputed escrow of this market once the result is known.
  const ruleDisputes = (market: Market, result: Side) =>
    run(async () => {
      const service = requireEscrow();
      for (const funderSide of ["YES", "NO"] as Side[]) {
        const key = keyFor(`o:${market.id}:${funderSide}`);
        for (const contract of await service.listByKey(key.pub)) {
          if (contract.status !== "Disputed") continue;
          await service.rule(
            contract.id,
            funderSide === result ? "Refund" : "Release",
            key,
          );
        }
      }
    }, "Rulings submitted");

  // Player: move each escrow forward. Bring in the oracle, trigger the fallback if the oracle
  // missed its deadline, then claim whatever has been written to a claim pool.
  const collect = (order: Order, match: Match, take: Take, asMaker: boolean) =>
    run(async () => {
      const service = requireEscrow();
      const key = keyFor(asMaker ? `order:${order.id}` : `take:${order.id}`);
      const ids = [match.escrowA, take.escrowB];
      const now = Date.now() / 1000;
      let acted = false;

      for (const id of ids) {
        const contract = await service.get(id);
        if (contract?.status === "Active" && now >= contract.timeout) {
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
        throw new Error("Nothing to do yet. Waiting for the oracle to rule.");
    }, "Done");

  // The loser hands the winner two signatures: release the loser's escrow, refund the winner's.
  // No oracle, no fee, no waiting.
  const concede = (order: Order, match: Match, take: Take, asMaker: boolean) =>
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

  // The maker is the recipient of the taker's escrow, so their Refund signature lets the taker take it back.
  const declineTake = (order: Order, take: Take) =>
    run(async () => {
      const service = requireEscrow();
      const signature = await service.signResolution(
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

  // Submit the other player's signatures with our own key.
  const applySettlement = (
    order: Order,
    settlement: Settlement,
    asMaker: boolean,
  ) =>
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
    attest,
    ruleDisputes,
    collect,
    applySettlement,
    declineTake,
    concede,
  };
}
