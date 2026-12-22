import { useEffect, useState } from "react";
import { nowSecs } from "../lib/lifecycle";

/** Current time in seconds, refreshed on an interval, so countdowns and time-gated buttons update without a click. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(nowSecs);

  useEffect(() => {
    const timer = setInterval(() => setNow(nowSecs()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}
