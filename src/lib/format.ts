import { nowSecs } from "./lifecycle";

export const formatSats = (sats: number) => `${sats.toLocaleString()} sats`;

export const shortId = (value: string) =>
  value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;

export const formatDateTime = (secs: number) =>
  new Date(secs * 1000).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function formatDuration(secs: number): string {
  if (secs < 3600) return `${Math.max(1, Math.round(secs / 60))} min`;
  if (secs < 86400) return `${+(secs / 3600).toFixed(1)} h`;
  return `${+(secs / 86400).toFixed(1)} d`;
}

export function relativeTime(secs: number, now = nowSecs()): string {
  const diff = secs - now;
  return diff <= 0 ? "now" : `in ${formatDuration(diff)}`;
}
