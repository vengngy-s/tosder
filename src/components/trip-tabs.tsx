import Link from "next/link";

export function TripTabs({ id, current }: { id: string; current: "view" | "itinerary" | "budget" }) {
  return (
    <nav aria-label="Trip" className="flex gap-1 border-b border-line">
      {([["view", "Overview"], ["itinerary", "Daily plan"], ["budget", "Budget"]] as const).map(([path, label]) => (
        <Link key={path} href={`/trips/${path}?id=${id}`} aria-current={path === current ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center border-b-4 px-4 font-semibold ${path === current ? "border-cap" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
      ))}
    </nav>
  );
}
