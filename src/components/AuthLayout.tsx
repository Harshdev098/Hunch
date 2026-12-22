import { Card } from "./ui";

interface AuthLayoutProps {
  step: 1 | 2;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthLayout({
  step,
  title,
  subtitle,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div>
        <p className="text-3xl font-extrabold tracking-tight">
          Hunch<span className="text-brand">.</span>
        </p>
        <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Step {step} of 2
        </p>
        <div className="mt-1 flex gap-1" aria-hidden>
          {[1, 2].map((n) => (
            <span
              key={n}
              className={`h-1 flex-1 rounded-full ${n <= step ? "bg-brand" : "bg-slate-200"}`}
            />
          ))}
        </div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className="mt-1 text-slate-600">{subtitle}</p>
      </div>
      <Card>{children}</Card>
      {footer && (
        <div className="text-center text-sm text-slate-500">{footer}</div>
      )}
    </div>
  );
}
