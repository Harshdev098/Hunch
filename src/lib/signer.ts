import {
  finalizeEvent,
  getPublicKey,
  type Event,
  type EventTemplate,
} from "nostr-tools/pure";

export interface Signer {
  pubkey: string;
  signEvent: (template: EventTemplate) => Promise<Event>;
}

interface Nip07 {
  getPublicKey(): Promise<string>;
  signEvent(event: EventTemplate): Promise<Event>;
}

const injected = () => (window as unknown as { nostr?: Nip07 }).nostr;

// Extensions inject window.nostr a moment after the page loads, so wait briefly before giving up.
async function waitForExtension(timeoutMs: number): Promise<Nip07 | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const nostr = injected();
    if (nostr) return nostr;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

export async function connectExtension(timeoutMs = 2000): Promise<Signer> {
  const nostr = await waitForExtension(timeoutMs);
  if (!nostr)
    throw new Error(
      "No Nostr extension found. Install one such as Alby or nos2x, then try again.",
    );
  return {
    pubkey: await nostr.getPublicKey(),
    signEvent: (template) => nostr.signEvent(template),
  };
}

export function secretKeySigner(secret: Uint8Array): Signer {
  return {
    pubkey: getPublicKey(secret),
    signEvent: async (template) => finalizeEvent(template, secret),
  };
}
