import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Button, Card, inputClass } from "../components/ui";
import { useNostr } from "../context/Nostr";
import { useToast } from "../context/Toast";
import { useWallet } from "../context/WalletManager";
import type { RootState } from "../redux/store";
import type { Contract } from "../types";
import { Link } from "react-router";
import { selectBets, type Bet } from "../redux/slices/MarketSlice";
import { keyLabels } from "../lib/betKeys";

function ContractCard({ contract, bet }: { contract: Contract; bet?: Bet }) {
  return (
    <Card className="grid gap-1 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="break-all text-xs text-slate-500">{contract.id}</code>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">
          {contract.status}
        </span>
      </div>
      <p>
        <b>{contract.sats}</b> sats · locked until{" "}
        {new Date(contract.timeout * 1000).toLocaleString()}
      </p>
      {bet && (
        <p className="text-slate-500">
          Escrow {bet.match.escrowA === contract.id ? "A" : "B"} of your bet on{" "}
          <Link to={`/bet/${bet.order.id}`} className="font-semibold underline">
            {bet.market.question}
          </Link>
        </p>
      )}
    </Card>
  );
}
export function Escrows() {
  const { escrow } = useWallet();
  const { pubkey, keyFor } = useNostr();
  const notify = useToast();
  const { orders, takes } = useSelector((state: RootState) => state.market);
  const [mine, setMine] = useState<Contract[]>([]);
  const [lookupId, setLookupId] = useState("");
  const [found, setFound] = useState<{
    contract: Contract;
    note: string;
  } | null>(null);
  const bets = useSelector((state: RootState) =>
    selectBets(state, pubkey ?? ""),
  );
  const betFor = (escrowId: string) =>
    bets.find(
      (bet) => bet.match.escrowA === escrowId || bet.take.escrowB === escrowId,
    );

  // Every bet uses its own key, so each key this wallet has used is one listEscrows call.
  const labelList = useMemo(() => {
    const labels = [
      ...Object.values(orders)
        .filter((o) => o.maker === pubkey)
        .flatMap((o) => Object.values(keyLabels("order", o.id, o.v))),
      ...Object.values(takes)
        .filter((t) => t.taker === pubkey)
        .flatMap((t) => Object.values(keyLabels("take", t.order, t.v))),
    ];
    return [...new Set(labels)].join(",");
  }, [orders, takes, pubkey]);

  useEffect(() => {
    if (!escrow) return;
    const labels = labelList.split(",").filter(Boolean);
    Promise.all(labels.map((label) => escrow.listByKey(keyFor(label).pub)))
      .then((lists) =>
        setMine([...new Map(lists.flat().map((c) => [c.id, c])).values()]),
      )
      .catch((error) => console.error("Could not list escrows", error));
  }, [escrow, keyFor, labelList]);

  const lookup = async () => {
    if (!escrow) return;
    try {
      const contract = await escrow.get(lookupId.trim());
      if (!contract)
        throw new Error("No escrow with that id on this federation");
      const pool = await escrow.claimPool(contract.id);
      const msats =
        pool?.claimer.reduce((sum, [, amount]) => sum + amount, 0) ?? 0;
      setFound({
        contract,
        note: pool
          ? `${msats / 1000} sats waiting in the claim pool`
          : "No claim pool",
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Lookup failed", "error");
    }
  };

  return (
    <div className="grid gap-4">
      <Card>
        <h2 className="mb-3 text-lg font-extrabold">Look up an escrow</h2>
        <div className="flex gap-2">
          <input
            className={inputClass}
            placeholder="escrow id"
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
          />
          <Button disabled={!lookupId.trim()} onClick={lookup}>
            Look up
          </Button>
        </div>
      </Card>
      {found && (
        <ContractCard
          contract={found.contract}
          bet={betFor(found.contract.id)}
        />
      )}
      <h2 className="mt-2 text-lg font-extrabold">Your escrows</h2>
      {mine.length === 0 && (
        <p className="text-sm text-slate-500">No escrows for your keys yet.</p>
      )}
      {mine.map((contract) => (
        <ContractCard
          key={contract.id}
          contract={contract}
          bet={betFor(contract.id)}
        />
      ))}
    </div>
  );
}
