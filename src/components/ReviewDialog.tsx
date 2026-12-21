import { formatDateTime, formatDuration, formatSats } from "../lib/format";
import { rulingWindow } from "../lib/lifecycle";
import type { Market, Side } from "../types";
import { Button, Modal } from "./ui";

interface ReviewDialogProps {
  market: Market;
  mySide: Side;
  stake: number; // what this player locks
  counterStake: number; // what the opponent locks
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ReviewDialog({
  market,
  mySide,
  stake,
  counterStake,
  busy,
  onConfirm,
  onClose,
}: ReviewDialogProps) {
  const rows: [string, string][] = [
    ["You lock now", formatSats(stake)],
    ["Your opponent locks", formatSats(counterStake)],
    [`If ${mySide} happens you receive`, formatSats(stake + counterStake)],
    ["Funds stay locked until", formatDateTime(market.resolveAt)],
    [
      "Oracle must rule within",
      `${formatDuration(rulingWindow(market))} once brought in`,
    ],
    ["If the oracle never rules", "Both stakes are refunded"],
    ["Oracle fee", "None"],
  ];

  return (
    <Modal title="Review before you lock funds" onClose={onClose}>
      <dl className="divide-y divide-slate-100 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-slate-500">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
        Your sats go into an escrow contract on the federation, not to anyone's
        wallet. The federation also charges a small one-time fee to create it.
      </p>
      <Button className="mt-4 w-full" disabled={busy} onClick={onConfirm}>
        {busy ? "Locking funds…" : `Lock ${formatSats(stake)}`}
      </Button>
    </Modal>
  );
}
