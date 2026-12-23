import { useState } from "react";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { Button, inputClass } from "./ui";

type Method = "extension" | "nsec" | "npub";

const METHODS: { id: Method; label: string }[] = [
  { id: "extension", label: "Extension" },
  { id: "nsec", label: "Private key" },
  { id: "npub", label: "Public key" },
];

// Runs a login attempt with a busy state and an error toast. Waits one tick first so the button
// repaints before a slow key derivation blocks the page.
function useAttempt() {
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  const attempt = async (action: () => Promise<void> | void) => {
    setBusy(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      await action();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not sign in",
        "error",
      );
      setBusy(false);
    }
  };

  return { busy, attempt };
}

export function LoginForm() {
  const { loginWithExtension, loginWithNsec, loginWithNpub } = useNostr();
  const { busy, attempt } = useAttempt();
  const [method, setMethod] = useState<Method>("extension");
  const [secret, setSecret] = useState("");
  const [password, setPassword] = useState("");
  const [npub, setNpub] = useState("");

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {METHODS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setMethod(id)}
            className={`rounded-lg py-1.5 text-sm font-semibold ${method === id ? "bg-white shadow-sm" : "text-slate-500"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {method === "extension" && (
        <>
          <p className="text-sm text-slate-600">
            The safest way. Your private key stays in a Nostr extension such as
            Alby or nos2x, and it asks you before signing.
          </p>
          <Button disabled={busy} onClick={() => attempt(loginWithExtension)}>
            {busy ? "Waiting for your extension…" : "Sign in with extension"}
          </Button>
        </>
      )}

      {method === "nsec" && (
        <>
          <p className="text-sm text-slate-600">
            Your key is encrypted with a password and kept only in this browser.
            You enter the password each time you return.
          </p>
          <input
            className={inputClass}
            type="password"
            autoComplete="off"
            placeholder="nsec1…"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
          />
          <input
            className={inputClass}
            type="password"
            autoComplete="new-password"
            placeholder="Choose a password (8+ characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button
            disabled={busy || !secret.trim() || !password}
            onClick={() => attempt(() => loginWithNsec(secret, password))}
          >
            {busy ? "Encrypting your key…" : "Sign in with private key"}
          </Button>
        </>
      )}

      {method === "npub" && (
        <>
          <p className="text-sm text-slate-600">
            Read-only. You can browse markets, but you cannot trade or publish.
          </p>
          <input
            className={inputClass}
            placeholder="npub1…"
            value={npub}
            onChange={(e) => setNpub(e.target.value)}
          />
          <Button
            disabled={busy || !npub.trim()}
            onClick={() => attempt(() => loginWithNpub(npub))}
          >
            Browse read-only
          </Button>
        </>
      )}
    </div>
  );
}

export function UnlockForm() {
  const { unlock, logout } = useNostr();
  const { busy, attempt } = useAttempt();
  const [password, setPassword] = useState("");

  return (
    <div className="grid gap-3">
      <input
        className={inputClass}
        type="password"
        autoFocus
        placeholder="Your password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Button
        disabled={busy || !password}
        onClick={() => attempt(() => unlock(password))}
      >
        {busy ? "Unlocking…" : "Unlock"}
      </Button>
      <button className="text-sm text-slate-500 underline" onClick={logout}>
        Use a different account
      </button>
    </div>
  );
}
