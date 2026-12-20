import {
  generateMnemonic,
  getMnemonic,
  initialize,
  isInitialized,
  joinFederation as joinFederationWithSdk,
  listClients,
  openWallet,
  type Wallet,
} from "@fedimint/core-web";

export type FedimintWallet = Wallet;

async function ensureReady() {
  if (!isInitialized()) await initialize();
}

// The SDK refuses to join a federation until a mnemonic exists.
async function ensureMnemonic() {
  const existing = await getMnemonic();
  if (existing?.length) return;
  await generateMnemonic();
}

export async function openExistingWallet(): Promise<Wallet | null> {
  await ensureReady();
  const [first] = listClients();
  (window as any).wallet = await openWallet(first.id);
  return first ? openWallet(first.id) : null;
}

export async function joinFederation(inviteCode: string): Promise<Wallet> {
  await ensureReady();
  await ensureMnemonic();
  return joinFederationWithSdk(inviteCode);
}
