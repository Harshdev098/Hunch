import { schnorr } from '@noble/curves/secp256k1';
import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { Key } from '../types';

/** A fresh escrow key per label, derived from the Nostr secret so there is nothing else to back up. */
export const deriveKey = (secret: Uint8Array, label: string): Key => {
  const sk = hmac(sha256, secret, utf8ToBytes(label));
  return { sk, pub: '02' + bytesToHex(schnorr.getPublicKey(sk)) }; // x-only key with a 02 prefix
};

/** Signs a 32 byte digest as it is (BIP-340, no extra hashing). */
export const signDigest = (digestHex: string, key: Key): string =>
  bytesToHex(schnorr.sign(hexToBytes(digestHex), key.sk));

export const xonly = (pub: string): string => pub.slice(2);
