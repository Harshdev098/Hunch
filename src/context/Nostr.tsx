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
import { connectExtension, type Signer } from "../lib/signer";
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
const LOGIN_FLAG = "hunch.login"; // remembers that this browser signed in. Not a secret.
const FILTER: Filter = { kinds: Object.values(KIND), "#t": ["hunch"] };

type Status = "loading" | "loggedOut" | "ready";

interface NostrContextValue {
  status: Status;
  pubkey: string | null;
  keyFor: (label: string) => Key;
  publish: (kind: number, content: object, tags?: string[][]) => Promise<void>;
  login: () => Promise<void>;
  logout: () => void;
}

const NostrContext = createContext<NostrContextValue | null>(null);

export function NostrProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  const { wallet } = useWallet();
  const pool = useMemo(() => new SimplePool(), []);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [seed, setSeed] = useState<Uint8Array | null>(null);
  const [restoring, setRestoring] = useState(
    () => localStorage.getItem(LOGIN_FLAG) === "1",
  );

  // Reading needs no identity, so the feed starts immediately.
  useEffect(() => {
    const subscription = pool.subscribeMany(RELAYS, FILTER, {
      onevent: (event) => dispatch(ingest(event)),
    });
    return () => subscription.close();
  }, [pool, dispatch]);

  // Returning users are signed in again without a click.
  useEffect(() => {
    if (!restoring) return;
    connectExtension()
      .then(setSigner)
      .catch(() => localStorage.removeItem(LOGIN_FLAG))
      .finally(() => setRestoring(false));
  }, [restoring]);

  // Escrow keys come from the wallet recovery phrase, so they survive clearing the browser.
  useEffect(() => {
    if (!wallet) {
      setSeed(null);
      return;
    }
    loadSeed()
      .then(setSeed)
      .catch((error) =>
        console.error("Could not derive the wallet keys", error),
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
      if (!signer) throw new Error("Sign in with Nostr first");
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

  const login = useCallback(async () => {
    setSigner(await connectExtension());
    localStorage.setItem(LOGIN_FLAG, "1");
  }, []);

  const logout = useCallback(() => {
    setSigner(null);
    localStorage.removeItem(LOGIN_FLAG);
  }, []);

  const status: Status = restoring ? "loading" : signer ? "ready" : "loggedOut";

  return (
    <NostrContext.Provider
      value={{
        status,
        pubkey: signer?.pubkey ?? null,
        keyFor,
        publish,
        login,
        logout,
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
