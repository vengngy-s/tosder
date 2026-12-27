"use client";
import { ArrowLeft, UserRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { openTraveller } from "@/lib/explore";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState, PageHeader } from "./page-parts";
import { PhotoCreditsLink } from "./photo-credits-link";
import { PublicTripCard } from "./public-trip-card";
import { useSession } from "./session-provider";
import { useLoad } from "./use-load";

export function TravellerPage() {
  const id = useSearchParams().get("id") ?? "";
  const session = useSession();
  const mine = session.status === "signed-in" && session.user.user_id === id;
  const result = useLoad(() => openTraveller(id), id);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="This page" retry={() => void result.reload()} />;
  if (!result.data) {
    return mine ? <EmptyState icon={UserRound} title="You have no public page yet" action={<Link href="/trips" className="btn btn-primary">Open my trips</Link>}>It appears when you make a trip public, with your name, what you wrote about yourself and your public trips.</EmptyState>
      : <EmptyState icon={UserRound} title="Nothing to see here" action={<Link href="/explore" className="btn btn-primary">Explore trips</Link>}>This traveller has no public trips.</EmptyState>;
  }
  const { name, bio, trips } = result.data;
  return (
    <>
      <Link href="/explore" className="mb-4 inline-flex min-h-11 items-center gap-2 font-semibold text-link"><ArrowLeft size={19} aria-hidden />Explore</Link>
      <PageHeader title={name}>{trips.length === 1 ? "1 public trip" : `${trips.length} public trips`}</PageHeader>
      {bio && <p className="-mt-2 mb-8 max-w-[70ch] whitespace-pre-line break-words text-lg">{bio}</p>}
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{trips.map((trip) => <PublicTripCard key={trip.id} trip={trip} by={false} />)}</ul>
      <PhotoCreditsLink />
    </>
  );
}
