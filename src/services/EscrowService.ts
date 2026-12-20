import type { ClaimPool, SigningKind, Wallet } from "@fedimint/core-web";
import type { Contract, Key, Outcome } from "../types";
import { signDigest, xonly } from "../utils/keys";

type Escrow = Wallet["escrow"];
type EscrowContract = NonNullable<Awaited<ReturnType<Escrow["getContract"]>>>;
// types.ts does not export DelegationAction, so take it from SigningKind.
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
    secs: number; // locked until now + secs
    resolutionSecs: number; // oracle ruling window once brought in
  }): Promise<string>;
  get(id: string): Promise<Contract | null>;
  listByKey(pub: string): Promise<Contract[]>;
  claimPool(id: string): Promise<ClaimPool | null>;
  claimable(id: string, key: Key): Promise<number>;
  engage(id: string, party: Key): Promise<void>;
  rule(id: string, outcome: Outcome, arbiter: Key): Promise<void>;
  claim(id: string, key: Key): Promise<void>;
  fallback(id: string, party: Key): Promise<void>;
  signResolution(id: string, outcome: Outcome, key: Key): Promise<string>;
  resolve(id: string, signature: string, key: Key): Promise<void>;
}

const statusName = (status: EscrowContract["status"]) =>
  typeof status === "string" ? status : Object.keys(status)[0];

const toContract = (c: EscrowContract): Contract => ({
  id: c.escrow_id,
  status: statusName(c.status),
  funder: c.funder_key,
  recipient: c.recipient_key,
  arbiter: c.arbiter_key,
  sats: Number(c.amount) / 1000,
  timeout: c.timeout,
  resolveBy:
    typeof c.status === "object" && "Disputed" in c.status
      ? c.status.Disputed.resolve_by
      : undefined,
  resolutionPeriod: c.resolution_period,
  fallback:
    typeof c.default_fallback === "string"
      ? c.default_fallback
      : Object.keys(c.default_fallback)[0],
  arbiterFee: Number(c.arbiter_fee) / 1000,
});

const WAIT_MS = 60_000;

// The module's subscribe* methods stream states for an operation. Wait for the state we need,
// fail on a Failed state, and always unsubscribe.
async function untilState<S extends string | { Failed: { reason: string } }>(
  subscribe: (
    operationId: string,
    onState: (state: S) => void,
    onError: (error: string) => void,
  ) => unknown,
  operationId: string,
  isDone: (state: S) => boolean,
): Promise<void> {
  let finish!: () => void;
  let fail!: (error: Error) => void;
  const finished = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  const timer = setTimeout(
    () => fail(new Error("Timed out waiting for the federation")),
    WAIT_MS,
  );

  const cancel = await subscribe(
    operationId,
    (state) => {
      if (isDone(state)) finish();
      else if (typeof state === "object") fail(new Error(state.Failed.reason));
    },
    (error) => fail(new Error(error)),
  );

  try {
    await finished;
  } finally {
    clearTimeout(timer);
    if (typeof cancel === "function") cancel();
  }
}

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

  // The signature one player hands to the other: Release from a funder, Refund from a recipient.
  async function signResolution(id: string, outcome: Outcome, key: Key) {
    const { digest } = await escrow.digestToSign(id, { Resolution: outcome });
    return signDigest(digest, key);
  }

  return {
    async create({ funder, recipient, arbiter, sats, secs, resolutionSecs }) {
      const res = await escrow.createContract({
        funderKey: funder.pub,
        recipientKey: recipient,
        arbiterKey: arbiter,
        arbiterFee: 0,
        amountMsats: sats * 1000,
        timeout: { secs, nanos: 0 },
        arbiterFeeKeys: [],
        resolutionPeriod: { secs: resolutionSecs, nanos: 0 },
        defaultFallback: "Refund", // a silent oracle voids the bet
      });
      // Only return once the federation accepted it, so the other side can read the contract.
      await untilState(
        escrow.subscribeEscrowCreation.bind(escrow),
        res.operation_id,
        (s) => s === "Active",
      );
      return res.escrow_id;
    },

    async get(id) {
      const contract = await escrow.getContract(id);
      return contract && toContract(contract);
    },

    async listByKey(pub) {
      return (await escrow.listEscrows({ pubkey: pub })).map(toContract);
    },

    claimPool: (id) => escrow.getClaimPool(id),

    // Keys are compared x-only, like the federation does.
    async claimable(id, key) {
      const pool = await escrow.getClaimPool(id);
      const entry = pool?.claimer.find(
        ([pub]) => xonly(pub) === xonly(key.pub),
      );
      return entry ? entry[1] / 1000 : 0;
    },

    async engage(id, party) {
      const operationId = await escrow.engageArbiter(
        id,
        await delegate(id, party, "ArbiterEngaged", true),
      );
      await untilState(
        escrow.subscribeEscrowResolution.bind(escrow),
        operationId,
        (s) => s === "Disputed",
      );
    },

    async rule(id, outcome, arbiter) {
      const operationId = await escrow.submitArbiterDecision(
        id,
        outcome,
        await signResolution(id, outcome, arbiter),
        await delegate(id, arbiter, "ArbiterOutcome"),
      );
      await untilState(
        escrow.subscribeEscrowResolution.bind(escrow),
        operationId,
        (s) => s === "Released" || s === "Refunded" || s === "Split",
      );
    },

    async claim(id, key) {
      const operationId = await escrow.claimPayout(
        id,
        await delegate(id, key, "ClaimPayout"),
      );
      await untilState(
        escrow.subscribeClaimPayout.bind(escrow),
        operationId,
        (s) => s === "Claimed",
      );
    },

    // After resolve_by the module applies the contract's fallback. Ours is Refund, which writes a claim pool.
    async fallback(id, party) {
      const operationId = await escrow.triggerFallback(
        id,
        await delegate(id, party, "ResolveFallbackPolicy"),
      );
      await untilState(
        escrow.subscribeEscrowResolution.bind(escrow),
        operationId,
        (s) => s === "Refunded" || s === "Split" || s === "Disputed",
      );
    },

    signResolution,

    // The recipient collects a funder's Release, the funder collects a recipient's Refund.
    async resolve(id, signature, key) {
      const contract = await escrow.getContract(id);
      if (!contract) throw new Error("Escrow not found");
      const action: DelegationAction =
        xonly(contract.recipient_key) === xonly(key.pub)
          ? "FunderRelease"
          : "RecipientRefund";
      const operationId = await escrow.resolveEscrow(
        id,
        signature,
        await delegate(id, key, action),
      );
      await untilState(
        escrow.subscribeEscrowResolution.bind(escrow),
        operationId,
        (s) => s === "Released" || s === "Refunded",
      );
    },
  };
}
