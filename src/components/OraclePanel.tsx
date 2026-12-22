import { useOracleQueue } from "../hooks/useOracleQueue";
import { useNow } from "../hooks/useNow";
import { useTrading } from "../hooks/useTrading";
import { formatDuration } from "../lib/format";
import type { Market, Side } from "../types";
import { Button, Card } from "./ui";

export function OraclePanel({
  market,
  result,
}: {
  market: Market;
  result?: Side;
}) {
  const now = useNow();
  const { attest, ruleDisputes, busy } = useTrading();
  const queue = useOracleQueue(market);
  const secondsToEnd = market.resolveAt - now;
  const ended = secondsToEnd <= 0;

  return (
    <Card className="border-l-4 border-l-ink">
      <h2 className="text-lg font-extrabold">You are the oracle</h2>
      {!result ? (
        <>
          <p className="my-2 text-sm text-slate-600">
            {ended
              ? "The market has ended. Publish what actually happened."
              : `You can publish the result in ${formatDuration(secondsToEnd)}, when the market ends.`}
          </p>
          <div className="flex gap-2">
            <Button
              variant="yes"
              disabled={busy || !ended}
              onClick={() => attest(market, "YES")}
            >
              YES happened
            </Button>
            <Button
              variant="no"
              disabled={busy || !ended}
              onClick={() => attest(market, "NO")}
            >
              NO happened
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="my-2 text-sm text-slate-600">
            Result: {result}. Players now press Settle, which brings you in. You
            then sign one ruling per escrow, and Hunch does this automatically
            every 30 seconds while it is open.
          </p>
          <p className="mb-3 text-sm text-slate-500">
            {queue.locked} escrows still locked · {queue.disputed} waiting for
            your ruling · {queue.ruled} ruled
          </p>
          <Button
            disabled={busy || queue.disputed === 0}
            onClick={() => ruleDisputes(market, result).then(queue.refresh)}
          >
            {queue.disputed > 0
              ? `Rule on ${queue.disputed} escrows now`
              : "Nothing to rule on yet"}
          </Button>
        </>
      )}
    </Card>
  );
}
