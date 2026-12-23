import { AuthLayout } from "../components/AuthLayout";
import { LoginForm, UnlockForm } from "../components/LoginForm";
import { useNostr } from "../context/Nostr";

export function LoginPage() {
  const { status } = useNostr();
  const unlocking = status === "locked";

  return (
    <AuthLayout
      step={1}
      title={unlocking ? "Welcome back" : "Sign in with Nostr"}
      subtitle={
        unlocking
          ? "Enter the password you chose for your key."
          : "Your Nostr identity publishes your markets and offers. Choose how to sign in."
      }
    >
      {unlocking ? <UnlockForm /> : <LoginForm />}
    </AuthLayout>
  );
}
