import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  createEscrowService,
  type EscrowService,
} from "../services/EscrowService";
import {
  joinFederation,
  openExistingWallet,
  type FedimintWallet,
} from "../lib/sdk";
import type { CancelFunction, CreateBolt11Response } from "@fedimint/core-web";

interface WalletContextValue {
  wallet: FedimintWallet | null;
  escrow: EscrowService | null;
  balanceSats: number;
  join: (inviteCode: string) => Promise<void>;
  createDepositInvoice: (sats: number) => Promise<CreateBolt11Response>;
  watchDeposit: (
    operationId: string,
    onPaid: () => void,
    onFailed: (reason: string) => void,
  ) => Promise<CancelFunction>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [wallet, setWallet] = useState<FedimintWallet | null>(null);
  const [balanceSats, setBalanceSats] = useState(0);

  useEffect(() => {
    openExistingWallet()
      .then(setWallet)
      .catch((error) => console.error("Could not open the wallet", error))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!wallet) return;
    let disposed = false;
    let cancel: (() => void) | undefined;

    Promise.resolve(
      wallet.balance.subscribeBalance(
        (msats) => setBalanceSats(Math.floor(Number(msats) / 1000)),
        (error) => console.error("Balance subscription failed", error),
      ),
    ).then((stop) => {
      if (disposed) stop();
      else cancel = stop;
    });

    return () => {
      disposed = true;
      cancel?.();
    };
  }, [wallet]);

  const join = useCallback(async (inviteCode: string) => {
    setWallet(await joinFederation(inviteCode));
  }, []);

  const createDepositInvoice = useCallback(
    async (sats: number) => {
      if (!wallet) throw new Error("Join a federation first");
      return wallet.lightning.createInvoice(
        sats * 1000,
        `Hunch deposit of ${sats} sats`,
      );
    },
    [wallet],
  );

  // Resolves to the unsubscribe function once the stream is open.
  const watchDeposit = useCallback(
    async (
      operationId: string,
      onPaid: () => void,
      onFailed: (reason: string) => void,
    ) => {
      if (!wallet) throw new Error("Join a federation first");
      return wallet.lightning.subscribeLnReceive(
        operationId,
        (state) => {
          if (state === "claimed") onPaid();
          else if (typeof state === "object" && "canceled" in state)
            onFailed(state.canceled.reason);
        },
        onFailed,
      );
    },
    [wallet],
  );

  const escrow = useMemo(
    () => (wallet ? createEscrowService(wallet) : null),
    [wallet],
  );

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-500">
        Opening wallet…
      </div>
    );
  }

  return (
    <WalletContext.Provider
      value={{
        wallet,
        escrow,
        balanceSats,
        join,
        createDepositInvoice,
        watchDeposit,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
