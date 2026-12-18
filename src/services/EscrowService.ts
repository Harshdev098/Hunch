import type { SigningKind, Wallet } from "@fedimint/core-web";
import type { Contract, Key, Outcome } from "../types";
import { signDigest } from "../utils/keys";

type Escrow = Wallet["escrow"];
type EscrowContract = NonNullable<Awaited<ReturnType<Escrow["getContract"]>>>;
type DelegationAction = Extract<
  SigningKind,
  { Delegation: unknown }
>["Delegation"]["action"];

export interface EscrowService {
  create(p: {
    funder: Key;
    recipient: string;
    arbiter: string;
    sats: number;
    secs: number;
  }): Promise<string>;
  get(id: string): Promise<Contract | null>;
  listByKey(pub: string): Promise<Contract[]>;
  engage(id: string, party: Key): Promise<void>;
  rule(id: string, outcome: Outcome, arbiter: Key): Promise<void>;
  claim(id: string, key: Key): Promise<void>;
}

const toContract = (c: EscrowContract): Contract => ({
  id: c.escrow_id,
  status: typeof c.status === "string" ? c.status : Object.keys(c.status)[0],
  funder: c.funder_key,
  recipient: c.recipient_key,
  arbiter: c.arbiter_key,
  sats: Number(c.amount) / 1000,
  timeout: c.timeout,
});

export function createEscrowService(wallet: Wallet): EscrowService {
  const { escrow } = wallet;

  // Our keys never leave the app, so each action carries a delegation signed by the acting key.
  async function delegate(
    id: string,
    key: Key,
    action: DelegationAction,
    engage = false,
  ) {
    const { digest } = await escrow.digestToSign(id, {
      Delegation: { action, actor: key.pub },
    });
    return {
      pubkey: key.pub,
      delegation: signDigest(digest, key),
      ...(engage && {
        engage_message: signDigest(
          (await escrow.digestToSign(id, "Engage")).digest,
          key,
        ),
      }),
    };
  }

  return {
    async create({ funder, recipient, arbiter, sats, secs }) {
      const res = await escrow.createContract({
        funderKey: funder.pub,
        recipientKey: recipient,
        arbiterKey: arbiter,
        arbiterFee: 0,
        amountMsats: sats * 1000,
        timeout: { secs, nanos: 0 },
        arbiterFeeKeys: [],
        resolutionPeriod: { secs: 3600, nanos: 0 },
        defaultFallback: "Refund", // a silent oracle voids the bet
      });
      return res.escrow_id;
    },

    async get(id) {
      const contract = await escrow.getContract(id);
      return contract && toContract(contract);
    },

    async listByKey(pub) {
      return (await escrow.listEscrows({ pubkey: pub })).map(toContract);
    },

    async engage(id, party) {
      await escrow.engageArbiter(
        id,
        await delegate(id, party, "ArbiterEngaged", true),
      );
    },

    async rule(id, outcome, arbiter) {
      const { digest } = await escrow.digestToSign(id, { Resolution: outcome });
      await escrow.submitArbiterDecision(
        id,
        outcome,
        signDigest(digest, arbiter),
        await delegate(id, arbiter, "ArbiterOutcome"),
      );
    },

    async claim(id, key) {
      await escrow.claimPayout(id, await delegate(id, key, "ClaimPayout"));
    },
  };
}
