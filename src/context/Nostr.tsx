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
  lockSecretKey,
  parsePublicKey,
  parseSecretKey,
  unlockSecretKey,
} from "../lib/identity";
import { connectExtension, secretKeySigner, type Signer } from "../lib/signer";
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
const SESSION_KEY = "hunch.session";
const FILTER: Filter = { kinds: Object.values(KIND), "#t": ["hunch"] };

// What is remembered between visits. A private key is only ever stored encrypted with the user's password.
type StoredSession =
  | { method: "extension" }
  | { method: "npub"; pubkey: string }
  | { method: "nsec"; ncryptsec: string };

interface Session {
  pubkey: string;
  signer: Signer | null; // no signer means read-only
}

type Status = "loading" | "loggedOut" | "locked" | "ready";

interface NostrContextValue {
  status: Status;
  pubkey: string | null;
  readOnly: boolean;
  keyFor: (label: string) => Key;
  publish: (kind: number, content: object, tags?: string[][]) => Promise<void>;
  loginWithExtension: () => Promise<void>;
  loginWithNsec: (nsec: string, password: string) => Promise<void>;
  loginWithNpub: (npub: string) => void;
  unlock: (password: string) => Promise<void>;
  logout: () => void;
}

const NostrContext = createContext<NostrContextValue | null>(null);

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw) as StoredSession;
  } catch {
    // a corrupt entry is treated as signed out
  }
  return localStorage.getItem("hunch.login") === "1"
    ? { method: "extension" }
    : null; // sessions from before this change
}

export function NostrProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  const { wallet } = useWallet();
  const pool = useMemo(() => new SimplePool(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [locked, setLocked] = useState<string | null>(null); // an encrypted key waiting for its password
  const [seed, setSeed] = useState<Uint8Array | null>(null);
  const [restoring, setRestoring] = useState(true);

  // Reading needs no identity, so the feed starts immediately.
  useEffect(() => {
    const subscription = pool.subscribeMany(RELAYS, FILTER, {
      onevent: (event) => dispatch(ingest(event)),
    });
    return () => subscription.close();
  }, [pool, dispatch]);

  // Returning users are signed in again without a click, or asked for their password.
  useEffect(() => {
    const stored = readStored();
    const restore = async () => {
      if (stored?.method === "extension") {
        const signer = await connectExtension();
        setSession({ pubkey: signer.pubkey, signer });
      } else if (stored?.method === "npub") {
        setSession({ pubkey: stored.pubkey, signer: null });
      } else if (stored?.method === "nsec") {
        setLocked(stored.ncryptsec);
      }
    };
    restore()
      .catch(() => localStorage.removeItem(SESSION_KEY))
      .finally(() => setRestoring(false));
  }, []);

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

  const start = useCallback((next: Session, stored: StoredSession) => {
    setSession(next);
    setLocked(null);
    localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  }, []);

  const loginWithExtension = useCallback(async () => {
    const signer = await connectExtension();
    start({ pubkey: signer.pubkey, signer }, { method: "extension" });
  }, [start]);

  const loginWithNsec = useCallback(
    async (nsec: string, password: string) => {
      if (password.length < 8)
        throw new Error("Choose a password of at least 8 characters");
      const secret = parseSecretKey(nsec);
      const signer = secretKeySigner(secret);
      start(
        { pubkey: signer.pubkey, signer },
        { method: "nsec", ncryptsec: lockSecretKey(secret, password) },
      );
    },
    [start],
  );

  const loginWithNpub = useCallback(
    (input: string) => {
      const pubkey = parsePublicKey(input);
      start({ pubkey, signer: null }, { method: "npub", pubkey });
    },
    [start],
  );

  const unlock = useCallback(
    async (password: string) => {
      if (!locked) return;
      const signer = secretKeySigner(unlockSecretKey(locked, password));
      setSession({ pubkey: signer.pubkey, signer });
      setLocked(null);
    },
    [locked],
  );

  const logout = useCallback(() => {
    setSession(null);
    setLocked(null);
    localStorage.removeItem(SESSION_KEY);
  }, []);

  const keyFor = useCallback(
    (label: string) => {
      if (!seed) throw new Error("Wallet keys are not ready yet");
      return deriveKey(seed, label);
    },
    [seed],
  );

  const publish = useCallback(
    async (kind: number, content: object, tags: string[][] = []) => {
      if (!session) throw new Error("Sign in first");
      if (!session.signer)
        throw new Error(
          "You are in read-only mode. Sign in with an extension or private key to do this.",
        );
      const event = await session.signer.signEvent({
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
    [session, pool, dispatch],
  );

  const status: Status = restoring
    ? "loading"
    : session
      ? "ready"
      : locked
        ? "locked"
        : "loggedOut";

  return (
    <NostrContext.Provider
      value={{
        status,
        pubkey: session?.pubkey ?? null,
        readOnly: session !== null && session.signer === null,
        keyFor,
        publish,
        loginWithExtension,
        loginWithNsec,
        loginWithNpub,
        unlock,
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
