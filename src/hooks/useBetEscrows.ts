import { useCallback, useEffect, useState } from "react";
import type { ClaimPool } from "@fedimint/core-web";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { isFinal } from "../lib/lifecycle";
import type { Bet } from "../redux/slices/MarketSlice";
import type { Contract } from "../types";
import { xonly } from "../utils/keys";
import { escrowKeys } from "../lib/betKeys";

const POLL_MS = 15_000;

interface EscrowState {
  contracts: (Contract | null)[]; // [escrow A funded by the maker, escrow B funded by the taker]
  pools: (ClaimPool | null)[];
  claimable: number; // sats this player can claim right now
  loading: boolean;
}

export function useBetEscrows({ asMaker, order, match, take }: Bet) {
  const { escrow } = useWallet();
  const { keyFor } = useNostr();
  const [state, setState] = useState<EscrowState>({
    contracts: [],
    pools: [],
    claimable: 0,
    loading: true,
  });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!escrow) return;
    const keys = escrowKeys(keyFor, { order, take, asMaker });
    const mine = [keys.a.pub, keys.b.pub]; // my key in escrow A, my key in escrow B
    const ids = [match.escrowA, take.escrowB];

    const load = async () => {
      const [contracts, pools] = await Promise.all([
        Promise.all(ids.map((id) => escrow.get(id))),
        Promise.all(ids.map((id) => escrow.claimPool(id))),
      ]);
      const claimable = pools
        .flatMap((pool, index) =>
          (pool?.claimer ?? []).filter(
            ([pub]) => xonly(pub) === xonly(mine[index]),
          ),
        )
        .reduce((sum, [, msats]) => sum + msats / 1000, 0);
      setState({ contracts, pools, claimable, loading: false });
      // Closed contracts never change again, so stop asking. An action calls refresh() instead.
      if (contracts.every(isFinal)) clearInterval(timer);
    };

    const timer = setInterval(() => load().catch(() => undefined), POLL_MS);
    load().catch(() => undefined);
    return () => clearInterval(timer);
  }, [
    escrow,
    keyFor,
    asMaker,
    order,
    take,
    match.escrowA,
    take.escrowB,
    version,
  ]);

  return { ...state, refresh };
}
