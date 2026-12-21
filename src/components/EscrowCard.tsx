import type { ClaimPool } from "@fedimint/core-web";
import { formatDateTime, formatDuration, shortId } from "../lib/format";
import type { Contract } from "../types";
import { xonly } from "../utils/keys";
import { Card } from "./ui";

const STATUS_STYLE: Record<string, string> = {
  Active: "bg-amber-100 text-amber-800",
  Disputed: "bg-violet-100 text-violet-800",
  Released: "bg-emerald-100 text-emerald-800",
  Refunded: "bg-sky-100 text-sky-800",
  Split: "bg-slate-200 text-slate-700",
};

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-slate-100 py-2 text-sm first:border-t-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

interface EscrowCardProps {
  label: string; // "Escrow A"
  contract: Contract | null;
  pool: ClaimPool | null;
  youFund: boolean;
  myPub: string;
}

export function EscrowCard({
  label,
  contract,
  pool,
  youFund,
  myPub,
}: EscrowCardProps) {
  if (!contract)
    return (
      <Card className="text-sm text-slate-500">
        {label}: not found on this federation yet.
      </Card>
    );

  return (
    <Card>
      <div className="mb-1 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-extrabold">{label}</h3>
          <p className="text-xs text-slate-500">
            {youFund
              ? "You lock this stake"
              : "Your opponent locks this stake. You win it if you are right."}
          </p>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[contract.status] ?? "bg-slate-100"}`}
        >
          {contract.status}
        </span>
      </div>
      <dl>
        <Detail label="Amount">{contract.sats.toLocaleString()} sats</Detail>
        <Detail label="Locked by">
          {youFund ? "You" : "Your opponent"}{" "}
          <code className="text-xs text-slate-400">
            {shortId(contract.funder)}
          </code>
        </Detail>
        <Detail label="Paid to">
          {youFund ? "Your opponent" : "You"}{" "}
          <code className="text-xs text-slate-400">
            {shortId(contract.recipient)}
          </code>
        </Detail>
        <Detail label="Oracle (arbiter)">
          <code className="text-xs text-slate-400">
            {shortId(contract.arbiter)}
          </code>
        </Detail>
        <Detail label="Locked until">{formatDateTime(contract.timeout)}</Detail>
        <Detail label="Oracle ruling window">
          {formatDuration(contract.resolutionPeriod)} once brought in
        </Detail>
        {contract.resolveBy && (
          <Detail label="Oracle must rule by">
            {formatDateTime(contract.resolveBy)}
          </Detail>
        )}
        <Detail label="If the oracle is silent">
          {contract.fallback === "Refund"
            ? "Stake refunded to the funder"
            : contract.fallback}
        </Detail>
        <Detail label="Oracle fee">
          {contract.arbiterFee === 0 ? "None" : `${contract.arbiterFee} sats`}
        </Detail>
        <Detail label="Escrow id">
          <button
            className="font-mono text-xs text-slate-500 hover:underline"
            onClick={() => navigator.clipboard.writeText(contract.id)}
            title="Copy"
          >
            {shortId(contract.id)}
          </button>
        </Detail>
      </dl>
      {pool && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
          <p className="mb-1 font-semibold">Waiting to be claimed</p>
          {pool.claimer.map(([pub, msats]) => (
            <p key={pub} className="flex justify-between text-slate-600">
              <span>
                {xonly(pub) === xonly(myPub) ? "You" : "Other key"}{" "}
                <code className="text-xs text-slate-400">{shortId(pub)}</code>
              </span>
              <span>{msats / 1000} sats</span>
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
