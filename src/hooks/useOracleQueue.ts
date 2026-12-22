import { useCallback, useEffect, useState } from "react";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { isFinal } from "../lib/lifecycle";
import type { Market } from "../types";

const POLL_MS = 15_000;

export function useOracleQueue(market: Market) {
  const { escrow } = useWallet();
  const { keyFor } = useNostr();
  const [counts, setCounts] = useState({ locked: 0, disputed: 0, ruled: 0 });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!escrow) return;
    const load = async () => {
      // Escrows funded by a YES backer sit under the YES key, the others under the NO key.
      const lists = await Promise.all(
        (["YES", "NO"] as const).map((side) =>
          escrow.listByKey(keyFor(`o:${market.id}:${side}`).pub),
        ),
      );
      const all = lists.flat();
      setCounts({
        locked: all.filter((c) => c.status === "Active").length,
        disputed: all.filter((c) => c.status === "Disputed").length,
        ruled: all.filter(isFinal).length,
      });
    };

    load().catch(() => undefined);
    const timer = setInterval(() => load().catch(() => undefined), POLL_MS);
    return () => clearInterval(timer);
  }, [escrow, keyFor, market.id, version]);

  return { ...counts, refresh };
}
