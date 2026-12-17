import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createEscrowService, type EscrowService } from '../services/EscrowService';
import { joinFederation, openExistingWallet, type FedimintWallet } from '../lib/sdk';

interface WalletContextValue {
  wallet: FedimintWallet | null;
  escrow: EscrowService | null;
  balanceSats: number;
  join: (inviteCode: string) => Promise<void>;
  deposit: (ecashNotes: string) => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [wallet, setWallet] = useState<FedimintWallet | null>(null);
  const [balanceSats, setBalanceSats] = useState(0);

  useEffect(() => {
    openExistingWallet()
      .then(setWallet)
      .catch((error) => console.error('Could not open the wallet', error))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!wallet) return;
    const refresh = async () => {
      const msats = await wallet.balance.getBalance();
      setBalanceSats(Math.floor(Number(msats) / 1000));
    };
    refresh().catch(() => undefined);
    const timer = setInterval(() => refresh().catch(() => undefined), 4000);
    return () => clearInterval(timer);
  }, [wallet]);

  const join = useCallback(async (inviteCode: string) => {
    setWallet(await joinFederation(inviteCode));
  }, []);

  const deposit = useCallback(
    async (ecashNotes: string) => {
      if (!wallet) throw new Error('Join a federation first');
      await wallet.mint.redeemEcash(ecashNotes);
    },
    [wallet],
  );

  const escrow = useMemo(() => (wallet ? createEscrowService(wallet) : null), [wallet]);

  if (!ready) {
    return <div className="grid min-h-screen place-items-center text-slate-500">Opening wallet…</div>;
  }

  return (
    <WalletContext.Provider value={{ wallet, escrow, balanceSats, join, deposit }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const value = useContext(WalletContext);
  if (!value) throw new Error('useWallet must be used inside WalletProvider');
  return value;
}
