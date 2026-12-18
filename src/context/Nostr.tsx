import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useDispatch } from "react-redux";
import type { Filter } from "nostr-tools";
import { SimplePool } from "nostr-tools/pool";
import {
  derivedSigner,
  extensionSigner,
  hasExtension,
  type Signer,
} from "../lib/signer";
import { ingest } from "../redux/slices/MarketSlice";
import type { AppDispatch } from "../redux/store";
import { KIND, type Key } from "../types";
import { deriveKey, loadSeed } from "../utils/keys";
import { useWallet } from "./WalletManager";

const RELAYS = [
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://relay.primal.net",
];
const SIGNER_PREFERENCE = "hunch.signer"; // 'extension' or unset. Not a secret.
const FILTER: Filter = { kinds: Object.values(KIND), "#t": ["hunch"] };

interface NostrContextValue {
  pubkey: string | null;
  signerKind: Signer["kind"] | null;
  keyFor: (label: string) => Key;
  publish: (kind: number, content: object, tags?: string[][]) => Promise<void>;
  connectExtension: () => Promise<void>;
}

const NostrContext = createContext<NostrContextValue | null>(null);

export function NostrProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  const { wallet } = useWallet();
  const pool = useMemo(() => new SimplePool(), []);
  const [seed, setSeed] = useState<Uint8Array | null>(null);
  const [signer, setSigner] = useState<Signer | null>(null);

  // Reading needs no identity, so the feed starts immediately.
  useEffect(() => {
    const subscription = pool.subscribeMany(RELAYS, FILTER, {
      onevent: (event) => dispatch(ingest(event)),
    });
    return () => subscription.close();
  }, [pool, dispatch]);

  // Once a wallet exists, derive the seed and pick who signs events.
  useEffect(() => {
    if (!wallet) return;
    const setup = async () => {
      const walletSeed = await loadSeed();
      setSeed(walletSeed);
      const wantsExtension =
        localStorage.getItem(SIGNER_PREFERENCE) === "extension" &&
        hasExtension();
      setSigner(
        wantsExtension
          ? await extensionSigner()
          : derivedSigner(deriveKey(walletSeed, "nostr").sk),
      );
    };
    setup().catch((error) =>
      console.error("Could not set up the Nostr identity", error),
    );
  }, [wallet]);

  const keyFor = useCallback(
    (label: string) => {
      if (!seed) throw new Error("Wallet keys are not ready yet");
      return deriveKey(seed, label);
    },
    [seed],
  );

  const publish = useCallback(
    async (kind: number, content: object, tags: string[][] = []) => {
      if (!signer) throw new Error("Nostr identity is not ready yet");
      const event = await signer.signEvent({
        kind,
        created_at: Math.floor(Date.now() / 1000),
        tags: [["t", "hunch"], ...tags],
        content: JSON.stringify(content),
      });
      const results = await Promise.allSettled(pool.publish(RELAYS, event));
      if (!results.some((result) => result.status === "fulfilled"))
        throw new Error("No relay accepted the event");
      dispatch(ingest(event)); // show our own event immediately
    },
    [signer, pool, dispatch],
  );

  const connectExtension = useCallback(async () => {
    setSigner(await extensionSigner());
    localStorage.setItem(SIGNER_PREFERENCE, "extension");
  }, []);

  return (
    <NostrContext.Provider
      value={{
        pubkey: signer?.pubkey ?? null,
        signerKind: signer?.kind ?? null,
        keyFor,
        publish,
        connectExtension,
      }}
    >
      {children}
    </NostrContext.Provider>
  );
}

export function useNostr() {
  const value = useContext(NostrContext);
  if (!value) throw new Error("useNostr must be used inside NostrProvider");
  return value;
}
