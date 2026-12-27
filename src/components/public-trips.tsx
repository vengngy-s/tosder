"use client";
import { Compass, Search as SearchIcon } from "lucide-react";
import { useState } from "react";
import { countryName } from "@/lib/countries";
import { exploreCountries, exploreTrips, type PublicTrip, type Search } from "@/lib/explore";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState } from "./page-parts";
import { PhotoCreditsLink } from "./photo-credits-link";
import { PublicTripCard } from "./public-trip-card";
import { useLoad } from "./use-load";

const everything: Search = { words: "", country: "", popular: false };

export function PublicTrips() {
  const [search, setSearch] = useState(everything);
  const [text, setText] = useState("");
  const countries = useLoad(() => exploreCountries(), "countries");
  const change = (part: Partial<Search>) => setSearch((old) => ({ ...old, ...part }));
  const field = "h-12 rounded-lg border border-field bg-card px-3 text-base text-ink";
  const choices = countries.status === "ready" ? countries.data : [];
  return (
    <>
      <form role="search" className="mb-4 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); change({ words: text }); }}>
        <div className="flex min-w-0 flex-1 basis-72 gap-2">
          <input type="search" aria-label="Search trips" placeholder="A place, a trip or a traveller" maxLength={100} value={text} onChange={(event) => { setText(event.target.value); if (!event.target.value) change({ words: "" }); }} className={`${field} min-w-0 flex-1`} />
          <button type="submit" className="btn btn-primary gap-2"><SearchIcon size={18} aria-hidden />Search</button>
        </div>
        <select aria-label="Country" value={search.country} onChange={(event) => change({ country: event.target.value })} className={field}>
          <option value="">All countries</option>
          {choices.map(({ country_code, trips }) => <option key={country_code} value={country_code}>{countryName(country_code)} ({trips})</option>)}
        </select>
        <select aria-label="Order" value={search.popular ? "popular" : "new"} onChange={(event) => change({ popular: event.target.value === "popular" })} className={field}>
          <option value="new">Newest first</option>
          <option value="popular">Most copied first</option>
        </select>
      </form>
      <Results key={JSON.stringify(search)} search={search} clear={() => { setText(""); setSearch(everything); }} />
    </>
  );
}

function Results({ search, clear }: { search: Search; clear: () => void }) {
  const first = useLoad(() => exploreTrips(search), "first");
  const [rest, setRest] = useState<{ list: PublicTrip[]; more: boolean } | null>(null);
  const [state, setState] = useState<"busy" | "failed" | null>(null);
  if (first.status === "loading") return <Loading />;
  if (first.status === "failed") return <LoadFailed what="Public trips" retry={() => void first.reload()} />;
  const list = [...first.data.list, ...(rest?.list ?? [])];
  const more = (rest ?? first.data).more;
  async function showMore() {
    setState("busy");
    try {
      const next = await exploreTrips(search, list.length);
      const known = new Set(list.map(({ id }) => id));
      setRest({ list: [...(rest?.list ?? []), ...next.list.filter(({ id }) => !known.has(id))], more: next.more });
      setState(null);
    } catch { setState("failed"); }
  }
  if (!list.length) {
    return search.words || search.country
      ? <EmptyState icon={Compass} title="No trips found" action={<button type="button" onClick={clear} className="btn btn-primary">Show all trips</button>}>Try another word, or a nearby country.</EmptyState>
      : <EmptyState icon={Compass} title="No published trips yet">Trips that travellers choose to make public will appear here.</EmptyState>;
  }
  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((trip) => <PublicTripCard key={trip.id} trip={trip} />)}</ul>
      {more && (
        <div className="mt-6 text-center">
          <button type="button" disabled={state === "busy"} onClick={() => void showMore()} className="btn btn-quiet border border-line disabled:opacity-60">{state === "busy" ? "Please wait…" : "Show more trips"}</button>
          {state === "failed" && <p role="alert" className="mt-2 text-danger">They didn&apos;t load. Check your connection and try again.</p>}
        </div>
      )}
      <PhotoCreditsLink />
    </>
  );
}
