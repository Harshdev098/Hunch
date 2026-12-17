import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Side } from '../types';

const variants = {
  primary: 'bg-ink text-white hover:bg-slate-800',
  brand: 'bg-brand text-ink hover:brightness-95',
  yes: 'bg-yes text-white hover:brightness-110',
  no: 'bg-no text-white hover:brightness-110',
  ghost: 'bg-white text-ink ring-1 ring-slate-200 hover:bg-slate-50',
};

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants };

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${className}`}>
      {children}
    </section>
  );
}

export const inputClass =
  'w-full rounded-lg border-0 bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-brand';

export function SideBadge({ side, children }: { side: Side; children?: ReactNode }) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-bold text-white ${side === 'YES' ? 'bg-yes' : 'bg-no'}`}
    >
      {children ?? side}
    </span>
  );
}

export function OddsBar({ yesPrice }: { yesPrice: number }) {
  return (
    <div className="flex h-9 overflow-hidden rounded-lg text-sm font-bold text-white">
      <div className="flex items-center bg-yes px-3" style={{ width: `${yesPrice}%` }}>
        YES {yesPrice}¢
      </div>
      <div className="flex flex-1 items-center justify-end bg-no px-3">NO {100 - yesPrice}¢</div>
    </div>
  );
}
