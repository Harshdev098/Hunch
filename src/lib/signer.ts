import {
  finalizeEvent,
  getPublicKey,
  type Event,
  type EventTemplate,
} from "nostr-tools/pure";

export interface Signer {
  kind: "derived" | "extension";
  pubkey: string;
  signEvent: (template: EventTemplate) => Promise<Event>;
}

interface Nip07 {
  getPublicKey(): Promise<string>;
  signEvent(event: EventTemplate): Promise<Event>;
}

const extension = () => (window as unknown as { nostr?: Nip07 }).nostr;

export const hasExtension = () => Boolean(extension());

export function derivedSigner(secret: Uint8Array): Signer {
  return {
    kind: "derived",
    pubkey: getPublicKey(secret),
    signEvent: async (t) => finalizeEvent(t, secret),
  };
}

export async function extensionSigner(): Promise<Signer> {
  const nostr = extension();
  if (!nostr) throw new Error("No Nostr extension found");
  return {
    kind: "extension",
    pubkey: await nostr.getPublicKey(),
    signEvent: (t) => nostr.signEvent(t),
  };
}
