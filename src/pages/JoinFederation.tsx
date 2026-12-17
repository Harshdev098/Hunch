import { useState } from 'react';
import { Button, Card, inputClass } from '../components/ui';
import { useToast } from '../context/Toast';
import { useWallet } from '../context/WalletManager';

const steps = [
  'Join a Fedimint federation that runs the escrow module',
  'Deposit ecash, then back YES or NO on any market',
  'When the oracle rules, collect your winnings',
];

export function JoinFederation() {
  const { join } = useWallet();
  const notify = useToast();
  const [invite, setInvite] = useState('');
  const [joining, setJoining] = useState(false);

  const submit = async () => {
    setJoining(true);
    try {
      await join(invite.trim());
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not join the federation', 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto grid min-h-screen max-w-md content-center gap-6 px-4">
      <div>
        <h1 className="text-6xl font-extrabold tracking-tight">
          Hunch<span className="text-brand">.</span>
        </h1>
        <p className="mt-2 text-lg text-slate-600">
          Prediction markets paid in ecash. Every bet sits in escrow until the result is in.
        </p>
      </div>
      <Card>
        <label htmlFor="invite" className="mb-2 block text-sm font-semibold">
          Federation invite code
        </label>
        <input
          id="invite"
          className={inputClass}
          placeholder="fed1…"
          value={invite}
          onChange={(e) => setInvite(e.target.value)}
        />
        <Button className="mt-3 w-full" disabled={!invite.trim() || joining} onClick={submit}>
          {joining ? 'Joining…' : 'Join federation'}
        </Button>
      </Card>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </div>
  );
}
