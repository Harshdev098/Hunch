import { useOracleQueue } from "../hooks/useOracleQueue";
import { useNow } from "../hooks/useNow";
import { useTrading } from "../hooks/useTrading";
import { formatDuration } from "../lib/format";
import type { Market, Side } from "../types";
import { Button, Card } from "./ui";
import { tradingClosed, tradingClosesAt } from "../lib/lifecycle";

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
  const canPublish = tradingClosed(market, now);
  const secondsToOpen = tradingClosesAt(market) - now;

  return (
    <Card className="border-l-4 border-l-ink">
      <h2 className="text-lg font-extrabold">You are the oracle</h2>
      {!result ? (
        <>
          <p className="my-2 text-sm text-slate-600">
            {canPublish
              ? "Trading has closed. Publish what actually happened."
              : `You can publish the result when trading closes, in ${formatDuration(secondsToOpen)}.`}
          </p>
          <div className="flex gap-2">
            <Button
              variant="yes"
              disabled={busy || !canPublish}
              onClick={() => attest(market, "YES")}
            >
              YES happened
            </Button>
            <Button
              variant="no"
              disabled={busy || !canPublish}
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
