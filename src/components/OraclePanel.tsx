import { useTrading } from "../hooks/useTrading";
import type { Market, Side } from "../types";
import { Button, Card } from "./ui";

export function OraclePanel({
  market,
  result,
}: {
  market: Market;
  result?: Side;
}) {
  const { attest, ruleDisputes, busy } = useTrading();
  const resolvable = Date.now() / 1000 >= market.resolveAt;

  return (
    <Card className="border-l-4 border-l-ink">
      <h2 className="text-lg font-extrabold">You are the oracle</h2>
      {!result ? (
        <>
          <p className="my-2 text-sm text-slate-600">
            {resolvable
              ? "Publish what actually happened."
              : "You can publish the result once the market has resolved."}
          </p>
          <div className="flex gap-2">
            <Button
              variant="yes"
              disabled={busy || !resolvable}
              onClick={() => attest(market, "YES")}
            >
              YES happened
            </Button>
            <Button
              variant="no"
              disabled={busy || !resolvable}
              onClick={() => attest(market, "NO")}
            >
              NO happened
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="my-2 text-sm text-slate-600">
            Result: {result}. Bets in this market are ruled on automatically
            while this app is open and you are signed in. You can also rule on
            them manually.
          </p>
          <Button disabled={busy} onClick={() => ruleDisputes(market, result)}>
            Rule on disputed bets
          </Button>
        </>
      )}
    </Card>
  );
}
