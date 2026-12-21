import { Route, Routes } from "react-router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Header } from "./components/Header";
import { NostrProvider } from "./context/Nostr";
import { ToastProvider } from "./context/Toast";
import { useWallet, WalletProvider } from "./context/WalletManager";
import { useNostr } from "./context/Nostr";
import { Onboarding } from "./pages/Onboarding";
import { MarketDetail } from "./pages/MarketDetail";
import { Markets } from "./pages/Markets";
import { Portfolio } from "./pages/Portfolio";
import { Escrows } from "./pages/Escrows";
import { useOracleAutopilot } from "./hooks/useOracleAutopilot";
import { BetDetail } from "./pages/BetDetail";

function Shell() {
  useOracleAutopilot();
  const { wallet } = useWallet();
  const { status } = useNostr();

  if (status === "loading")
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Signing you in…
      </div>
    );
  if (!wallet || status !== "ready") return <Onboarding />;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Markets />} />
          <Route path="/market/:id" element={<MarketDetail />} />
          <Route path="/bets" element={<Portfolio />} />
          <Route path="/escrows" element={<Escrows />} />
          <Route path="/bet/:orderId" element={<BetDetail />} />
        </Routes>
      </main>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <WalletProvider>
          <NostrProvider>
            <Shell />
          </NostrProvider>
        </WalletProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
