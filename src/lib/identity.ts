import { hexToBytes } from "@noble/hashes/utils";
import { decode } from "nostr-tools/nip19";
import { decrypt, encrypt } from "nostr-tools/nip49";

const HEX_KEY = /^[0-9a-f]{64}$/i;

export function parseSecretKey(input: string): Uint8Array {
  const value = input.trim();
  if (HEX_KEY.test(value)) return hexToBytes(value);
  try {
    const decoded = decode(value);
    if (decoded.type === "nsec") return decoded.data;
  } catch {
    // not bech32, fall through to the error below
  }
  throw new Error(
    "That is not a valid private key. It should start with nsec1.",
  );
}

export function parsePublicKey(input: string): string {
  const value = input.trim();
  if (HEX_KEY.test(value)) return value.toLowerCase();
  try {
    const decoded = decode(value);
    if (decoded.type === "npub") return decoded.data;
    if (decoded.type === "nprofile") return decoded.data.pubkey;
  } catch {
    // not bech32, fall through to the error below
  }
  throw new Error(
    "That is not a valid public key. It should start with npub1.",
  );
}

// NIP-49: the private key is encrypted with the user's password before it is stored.
export const lockSecretKey = (secret: Uint8Array, password: string) =>
  encrypt(secret, password);

export function unlockSecretKey(
  ncryptsec: string,
  password: string,
): Uint8Array {
  try {
    return decrypt(ncryptsec, password);
  } catch {
    throw new Error("Wrong password");
  }
}
