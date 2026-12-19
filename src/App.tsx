import { Route, Routes } from "react-router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Header } from "./components/Header";
import { NostrProvider } from "./context/Nostr";
import { ToastProvider } from "./context/Toast";
import { useWallet, WalletProvider } from "./context/WalletManager";
import { JoinFederation } from "./pages/JoinFederation";
import { MarketDetail } from "./pages/MarketDetail";
import { Markets } from "./pages/Markets";
import { Portfolio } from "./pages/Portfolio";
import { Escrows } from "./pages/Escrows";

function Shell() {
  const { wallet } = useWallet();
  if (!wallet) return <JoinFederation />;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Markets />} />
          <Route path="/market/:id" element={<MarketDetail />} />
          <Route path="/bets" element={<Portfolio />} />
          <Route path="/escrows" element={<Escrows />} />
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
