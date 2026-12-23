import { Navigate, Route, Routes } from "react-router";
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
import { ConnectPage } from "./pages/ConnectPage";
import { LoginPage } from "./pages/LoginPage";
import { Portfolio } from "./pages/Portfolio";
import { RequireWallet } from "./components/RequireWallet";

function Shell() {
  const { wallet } = useWallet();
  const { status, readOnly } = useNostr();
  useOracleAutopilot();

  if (status === "loading")
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Signing you in…
      </div>
    );

  // Step 1: no identity yet.
  if (status === "loggedOut" || status === "locked") {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Step 2: signed in, no wallet yet.
  if (!wallet && !readOnly) {
    return (
      <Routes>
        <Route path="/connect" element={<ConnectPage />} />
        <Route path="*" element={<Navigate to="/connect" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Markets />} />
        <Route path="market/:id" element={<MarketDetail />} />
        <Route
          path="bets"
          element={
            <RequireWallet>
              <Portfolio />
            </RequireWallet>
          }
        />
        <Route
          path="bet/:orderId"
          element={
            <RequireWallet>
              <BetDetail />
            </RequireWallet>
          }
        />
        <Route
          path="escrows"
          element={
            <RequireWallet>
              <Escrows />
            </RequireWallet>
          }
        />{" "}
      </Route>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route
        path="/connect"
        element={wallet ? <Navigate to="/" replace /> : <ConnectPage />}
      />{" "}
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
