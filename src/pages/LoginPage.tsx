import { useState } from "react";
import { AuthLayout } from "../components/AuthLayout";
import { Button } from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";

export function LoginPage() {
  const { login } = useNostr();
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await login();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not sign in",
        "error",
      );
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      step={1}
      title="Sign in with Nostr"
      subtitle="Your Nostr identity publishes your markets and offers. Your private key stays in your extension."
    >
      <Button className="w-full" disabled={busy} onClick={submit}>
        {busy ? "Waiting for your extension…" : "Sign in with Nostr extension"}
      </Button>
    </AuthLayout>
  );
}
