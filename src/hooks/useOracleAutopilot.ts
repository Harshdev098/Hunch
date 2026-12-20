import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import { useNostr } from "../context/Nostr";
import { useWallet } from "../context/WalletManager";
import { resultOf } from "../redux/slices/MarketSlice";
import type { RootState } from "../redux/store";
import { ruleMarket } from "../services/oracle";

const SWEEP_MS = 30_000;

export function useOracleAutopilot() {
  const { escrow } = useWallet();
  const { pubkey, keyFor } = useNostr();
  const { markets, attests } = useSelector((state: RootState) => state.market);
  const sweeping = useRef(false);

  useEffect(() => {
    if (!escrow || !pubkey) return;
    const resolved = Object.values(markets).filter(
      (m) => m.oracle === pubkey && resultOf(attests, m),
    );
    if (resolved.length === 0) return;

    const sweep = async () => {
      if (sweeping.current) return;
      sweeping.current = true;
      try {
        for (const market of resolved)
          await ruleMarket(escrow, keyFor, market, resultOf(attests, market)!);
      } catch (error) {
        console.error("Oracle sweep failed", error);
      } finally {
        sweeping.current = false;
      }
    };

    void sweep();
    const timer = setInterval(sweep, SWEEP_MS);
    return () => clearInterval(timer);
  }, [escrow, pubkey, keyFor, markets, attests]);
}
