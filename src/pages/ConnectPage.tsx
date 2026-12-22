import { useState } from "react";
import { npubEncode } from "nostr-tools/nip19";
import { AuthLayout } from "../components/AuthLayout";
import { Button, inputClass } from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";

export function ConnectPage() {
  const { join } = useWallet();
  const { pubkey, logout } = useNostr();
  const notify = useToast();
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await join(invite.trim());
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not join the federation",
        "error",
      );
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      step={2}
      title="Connect a federation"
      subtitle="Your sats live in a Fedimint federation that runs the escrow module. Ask the federation for its invite code."
      footer={
        pubkey && (
          <>
            Signed in as {npubEncode(pubkey).slice(0, 14)}… ·{" "}
            <button className="underline" onClick={logout}>
              Switch account
            </button>
          </>
        )
      }
    >
      <input
        className={inputClass}
        placeholder="Federation invite code (fed1…)"
        value={invite}
        onChange={(e) => setInvite(e.target.value)}
      />
      <Button
        className="mt-3 w-full"
        disabled={!invite.trim() || busy}
        onClick={submit}
      >
        {busy ? "Joining…" : "Join federation"}
      </Button>
    </AuthLayout>
  );
}
