import { schnorr } from "@noble/curves/secp256k1";
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import type { Key } from "../types";
import { getMnemonic } from "@fedimint/core-web";

/** One 32-byte seed for the whole app, derived from the wallet recovery phrase. Never stored. */
export async function loadSeed(): Promise<Uint8Array> {
  const words = await getMnemonic();
  if (!words?.length) throw new Error("The wallet has no recovery phrase yet");
  return hmac(
    sha256,
    utf8ToBytes("hunch/v1/seed"),
    utf8ToBytes(words.join(" ")),
  );
}

/** A fresh escrow key per label, derived from the Nostr secret so there is nothing else to back up. */
export const deriveKey = (seed: Uint8Array, label: string): Key => {
  const sk = hmac(sha256, seed, utf8ToBytes(label));
  return { sk, pub: "02" + bytesToHex(schnorr.getPublicKey(sk)) }; // x-only key with a 02 prefix
};

/** Signs a 32 byte digest as it is (BIP-340, no extra hashing). */
export const signDigest = (digestHex: string, key: Key): string =>
  bytesToHex(schnorr.sign(hexToBytes(digestHex), key.sk));

export const xonly = (pub: string): string => pub.slice(2);
