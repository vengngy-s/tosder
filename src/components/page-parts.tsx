import type { LucideIcon } from "lucide-react";
import { Milestone } from "./milestone";

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
      {children && <p className="mt-2 max-w-[60ch] text-lg text-muted">{children}</p>}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col items-start gap-6 rounded-2xl border border-line bg-card p-6 sm:flex-row sm:items-center sm:p-10">
      <Milestone className="h-28 w-20 shrink-0"><Icon size={26} aria-hidden /></Milestone>
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-1.5 max-w-[56ch] text-muted">{children}</p>
      </div>
    </section>
  );
}
