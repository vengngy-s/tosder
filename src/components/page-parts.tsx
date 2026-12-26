import type { LucideIcon } from "lucide-react";
import { Milestone } from "./milestone";

export function PageHeader({ title, action, children }: { title: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {children && <p className="mt-2 max-w-[60ch] text-lg text-muted">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, action, children }: { icon: LucideIcon; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-6 rounded-2xl border border-line bg-card p-6 sm:flex-row sm:items-center sm:p-10">
      <Milestone className="h-28 w-20 shrink-0"><Icon size={26} aria-hidden /></Milestone>
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1.5 max-w-[56ch] text-muted">{children}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </section>
  );
}
