import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Side } from "../types";

const variants = {
  primary: "bg-ink text-white hover:bg-slate-800",
  brand: "bg-brand text-white hover:bg-brand-dark",
  yes: "bg-yes text-white hover:brightness-110",
  no: "bg-no text-white hover:brightness-110",
  ghost: "bg-white text-ink ring-1 ring-slate-200 hover:bg-slate-50",
};
const sizes = { md: "px-4 py-2 text-sm", sm: "px-3 py-1.5 text-xs" };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70 ${className}`}
    >
      {children}
    </section>
  );
}

export const inputClass =
  "w-full rounded-lg border-0 bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 outline-none transition focus:bg-white focus:ring-2 focus:ring-brand";

const tones = {
  slate: "bg-slate-100 text-slate-600",
  green: "bg-yes-soft text-yes",
  red: "bg-no-soft text-no",
  amber: "bg-amber-100 text-amber-800",
  indigo: "bg-brand-soft text-brand",
};

export function Badge({
  tone = "slate",
  children,
}: {
  tone?: keyof typeof tones;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function SideBadge({
  side,
  children,
}: {
  side: Side;
  children?: ReactNode;
}) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-bold ${side === "YES" ? "bg-yes-soft text-yes" : "bg-no-soft text-no"}`}
    >
      {children ?? side}
    </span>
  );
}

export function OddsBar({ yesPrice }: { yesPrice: number }) {
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-no/30">
      <div
        className="bg-yes transition-all"
        style={{ width: `${yesPrice}%` }}
      />
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} />
  );
}

export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center">
      <h3 className="font-extrabold">{title}</h3>
      {children && (
        <div className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
          {children}
        </div>
      )}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-md sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
