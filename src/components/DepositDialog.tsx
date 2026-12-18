import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";
import { Button, inputClass } from "./ui";

const PRESETS = [1000, 5000, 20000];

export function DepositDialog({ onClose }: { onClose: () => void }) {
  const { createDepositInvoice, watchDeposit } = useWallet();
  const notify = useToast();
  const [sats, setSats] = useState(5000);
  const [invoice, setInvoice] = useState("");
  const [working, setWorking] = useState(false);
  const stopWatching = useRef<(() => void) | null>(null);

  // Stop listening for the payment when the dialog closes.
  useEffect(() => () => stopWatching.current?.(), []);

  const createInvoice = async () => {
    setWorking(true);
    try {
      const created = await createDepositInvoice(sats);
      setInvoice(created.invoice);
      stopWatching.current = await watchDeposit(
        created.operation_id,
        () => {
          notify("Deposit received");
          onClose();
        },
        (reason) => notify(`Deposit failed: ${reason}`, "error"),
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not create the invoice",
        "error",
      );
    } finally {
      setWorking(false);
    }
  };

  const copyInvoice = async () => {
    await navigator.clipboard.writeText(invoice);
    notify("Invoice copied");
  };

  return (
    <div
      className="fixed inset-0 z-40 grid place-items-center bg-ink/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-extrabold">Deposit with Lightning</h2>
        {!invoice ? (
          <>
            <div className="my-4 flex gap-2">
              {PRESETS.map((preset) => (
                <Button
                  key={preset}
                  variant={sats === preset ? "primary" : "ghost"}
                  onClick={() => setSats(preset)}
                >
                  {preset.toLocaleString()}
                </Button>
              ))}
            </div>
            <input
              type="number"
              min={1}
              className={`${inputClass} mb-3`}
              value={sats}
              onChange={(e) => setSats(Number(e.target.value))}
            />
            <Button
              className="w-full"
              disabled={working || sats < 1}
              onClick={createInvoice}
            >
              {working
                ? "Creating invoice…"
                : `Create invoice for ${sats.toLocaleString()} sats`}
            </Button>
          </>
        ) : (
          <>
            <div className="my-4 flex justify-center rounded-xl bg-white p-3 ring-1 ring-slate-200">
              <QRCodeSVG value={invoice} size={208} />
            </div>
            <p className="mb-3 break-all rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
              {invoice}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={copyInvoice}>
                Copy invoice
              </Button>
              <span className="text-sm text-slate-500">
                Waiting for payment…
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
