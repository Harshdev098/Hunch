import { useState } from "react";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";
import { Button, Card, inputClass } from "../components/ui";

type Busy = "login" | "join" | null;

function Step({
  number,
  title,
  done,
  children,
}: {
  number: number;
  title: string;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold text-white ${done ? "bg-yes" : "bg-ink"}`}
        >
          {done ? "✓" : number}
        </span>
        <h2 className="text-lg font-extrabold">{title}</h2>
      </div>
      {children}
    </Card>
  );
}

export function Onboarding() {
  const { wallet, join } = useWallet();
  const { status, login } = useNostr();
  const notify = useToast();
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState<Busy>(null);

  const attempt = async (kind: Busy, action: () => Promise<void>) => {
    setBusy(kind);
    try {
      await action();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Something went wrong",
        "error",
      );
    } finally {
      setBusy(null);
    }
  };

  const signedIn = status === "ready";

  return (
    <div className="mx-auto grid min-h-screen max-w-md content-center gap-5 px-4 py-10">
      <div>
        <h1 className="text-5xl font-extrabold tracking-tight">
          Hunch<span className="text-brand">.</span>
        </h1>
        <p className="mt-2 text-slate-600">
          Bet on real-world events with ecash. Two quick steps and you are in.
        </p>
      </div>
      <Step number={1} title="Sign in with Nostr" done={signedIn}>
        <p className="mb-3 text-sm text-slate-600">
          Your Nostr identity publishes your markets and orders. Your private
          key stays in your extension.
        </p>
        {!signedIn && (
          <Button
            className="w-full"
            disabled={busy !== null}
            onClick={() => attempt("login", login)}
          >
            {busy === "login"
              ? "Waiting for your extension…"
              : "Sign in with Nostr extension"}
          </Button>
        )}
      </Step>
      <Step number={2} title="Connect a federation" done={Boolean(wallet)}>
        <p className="mb-3 text-sm text-slate-600">
          Your sats live in a Fedimint federation that runs the escrow module.
        </p>
        {!wallet && (
          <>
            <input
              className={inputClass}
              placeholder="Federation invite code (fed1…)"
              value={invite}
              onChange={(e) => setInvite(e.target.value)}
            />
            <Button
              className="mt-3 w-full"
              disabled={!invite.trim() || busy !== null}
              onClick={() => attempt("join", () => join(invite.trim()))}
            >
              {busy === "join" ? "Joining…" : "Join federation"}
            </Button>
          </>
        )}
      </Step>
    </div>
  );
}
