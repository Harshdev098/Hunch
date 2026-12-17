import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { SimplePool } from 'nostr-tools/pool';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { ingest } from '../redux/slices/MarketSlice';
import type { AppDispatch } from '../redux/store';
import { KIND } from '../types';

const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const STORAGE_KEY = 'hunch.nsec';

interface NostrContextType {
  pubkey: string;
  secret: Uint8Array;
  publish: (kind: number, content: object, tags?: string[][]) => Promise<void>;
}

const NostrContext = createContext<NostrContextType | undefined>(undefined);

const loadSecret = (): Uint8Array => {
  let hex = localStorage.getItem(STORAGE_KEY);
  if (!hex) {
    hex = bytesToHex(generateSecretKey());
    localStorage.setItem(STORAGE_KEY, hex);
  }
  return hexToBytes(hex);
};

export const NostrProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dispatch = useDispatch<AppDispatch>();
  const pool = useMemo(() => new SimplePool(), []);
  const secret = useMemo(loadSecret, []);
  const pubkey = useMemo(() => getPublicKey(secret), [secret]);

  useEffect(() => {
    const sub = pool.subscribeMany(RELAYS, { kinds: Object.values(KIND), '#t': ['hunch'] } as any, {
      onevent: (event) => dispatch(ingest(event)),
    });
    return () => sub.close();
  }, [pool, dispatch]);

  const publish = useCallback(
    async (kind: number, content: object, tags: string[][] = []) => {
      const event = finalizeEvent(
        {
          kind,
          created_at: Math.floor(Date.now() / 1000),
          tags: [['t', 'hunch'], ...tags],
          content: JSON.stringify(content),
        },
        secret,
      );
      const results = await Promise.allSettled(pool.publish(RELAYS, event));
      if (!results.some((r) => r.status === 'fulfilled')) throw new Error('No relay accepted the event');
      dispatch(ingest(event)); // show our own events immediately
    },
    [pool, secret, dispatch],
  );

  return <NostrContext.Provider value={{ pubkey, secret, publish }}>{children}</NostrContext.Provider>;
};

export const useNostr = () => {
  const context = useContext(NostrContext);
  if (!context) throw new Error('useNostr must be used within NostrProvider');
  return context;
};
