import Link from "next/link";

export function TripTabs({ id, current }: { id: string; current: "view" | "itinerary" | "budget" | "people" }) {
  return (
    <nav aria-label="Trip" className="flex border-b border-line sm:gap-1">
      {([["view", "Overview"], ["itinerary", "Daily plan"], ["budget", "Budget"], ["people", "People"]] as const).map(([path, label]) => (
        <Link key={path} href={`/trips/${path}?id=${id}`} aria-current={path === current ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center whitespace-nowrap border-b-4 px-2.5 font-semibold sm:px-4 ${path === current ? "border-cap" : "border-transparent text-muted hover:text-ink"}`}>{label}</Link>
      ))}
    </nav>
  );
}
