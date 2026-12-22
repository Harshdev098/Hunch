import type { Bet } from "../redux/slices/MarketSlice";
import type { Key } from "../types";

type KeyFor = (label: string) => Key;
type Role = "order" | "take";

/** Written into new orders and takes. Bets made before this had one key per player. */
export const KEY_SCHEME = 2;

// Every escrow a player holds a key in gets its own key, so the federation cannot link the
// two escrows of a bet, or two bets of one player, through the keys inside the contracts.
export function keyLabels(role: Role, orderId: string, scheme?: number) {
  const base = `${role}:${orderId}`;
  return scheme === KEY_SCHEME
    ? { fund: `${base}:fund`, recv: `${base}:recv` }
    : { fund: base, recv: base };
}

export function playerKeys(
  keyFor: KeyFor,
  role: Role,
  orderId: string,
  scheme?: number,
) {
  const labels = keyLabels(role, orderId, scheme);
  return { fund: keyFor(labels.fund), recv: keyFor(labels.recv) };
}

/** The key this player holds in each escrow. The maker funds A and is paid from B, the taker the other way round. */
export function escrowKeys(
  keyFor: KeyFor,
  { order, take, asMaker }: Pick<Bet, "order" | "take" | "asMaker">,
) {
  const { fund, recv } = asMaker
    ? playerKeys(keyFor, "order", order.id, order.v)
    : playerKeys(keyFor, "take", order.id, take.v);
  return asMaker ? { a: fund, b: recv } : { a: recv, b: fund };
}
