import { useState } from 'react';
import { NavLink } from 'react-router';
import { useToast } from '../context/Toast';
import { useWallet } from '../context/WalletManager';
import { Button, inputClass } from './ui';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-white/15 text-white' : 'text-slate-300 hover:text-white'}`;

export function Header() {
  const { balanceSats, deposit } = useWallet();
  const notify = useToast();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [working, setWorking] = useState(false);

  const submit = async () => {
    setWorking(true);
    try {
      await deposit(notes.trim());
      notify('Deposit received');
      setNotes('');
      setOpen(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not redeem the ecash', 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <header className="bg-ink">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3">
        <NavLink to="/" className="mr-4 text-2xl font-extrabold tracking-tight text-white">
          Hunch<span className="text-brand">.</span>
        </NavLink>
        <nav className="flex gap-1">
          <NavLink to="/" end className={navClass}>
            Markets
          </NavLink>
          <NavLink to="/bets" className={navClass}>
            My bets
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white">
            {balanceSats.toLocaleString()} sats
          </span>
          <Button variant="brand" onClick={() => setOpen((v) => !v)}>
            Deposit
          </Button>
        </div>
      </div>
      {open && (
        <div className="mx-auto flex max-w-4xl gap-2 px-4 pb-4">
          <input
            className={inputClass}
            placeholder="Paste ecash notes to deposit"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button variant="brand" disabled={!notes.trim() || working} onClick={submit}>
            {working ? 'Redeeming…' : 'Redeem'}
          </Button>
        </div>
      )}
    </header>
  );
}
