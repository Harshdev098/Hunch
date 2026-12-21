import { Route, Routes } from "react-router";
import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { NostrProvider, useNostr } from "./context/Nostr";
import { ToastProvider } from "./context/Toast";
import { WalletProvider, useWallet } from "./context/WalletManager";
import { useOracleAutopilot } from "./hooks/useOracleAutopilot";
import { BetDetail } from "./pages/BetDetail";
import { Escrows } from "./pages/Escrows";
import { MarketDetail } from "./pages/MarketDetail";
import { Markets } from "./pages/Markets";
import { Onboarding } from "./pages/Onboarding";
import { Portfolio } from "./pages/Portfolio";

function Shell() {
  const { wallet } = useWallet();
  const { status } = useNostr();
  useOracleAutopilot();

  if (status === "loading")
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Signing you in…
      </div>
    );
  if (!wallet || status !== "ready") return <Onboarding />;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Markets />} />
        <Route path="market/:id" element={<MarketDetail />} />
        <Route path="bets" element={<Portfolio />} />
        <Route path="bet/:orderId" element={<BetDetail />} />
        <Route path="escrows" element={<Escrows />} />
      </Route>
    </Routes>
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
