import type { Key, Market, Side } from "../types";
import type { EscrowService } from "./EscrowService";

/** Rules on every disputed escrow of a market. Returns how many were ruled. */
export async function ruleMarket(
  service: EscrowService,
  keyFor: (label: string) => Key,
  market: Market,
  result: Side,
): Promise<number> {
  let ruled = 0;
  // Escrows funded by a YES backer use the YES key, so the key tells us whose stake it is.
  for (const funderSide of ["YES", "NO"] as Side[]) {
    const key = keyFor(`o:${market.id}:${funderSide}`);
    for (const contract of await service.listByKey(key.pub)) {
      if (contract.status !== "Disputed") continue;
      try {
        await service.rule(
          contract.id,
          funderSide === result ? "Refund" : "Release",
          key,
        );
        ruled++;
      } catch (error) {
        console.error(`Could not rule on ${contract.id}`, error);
      }
    }
  }
  return ruled;
}
