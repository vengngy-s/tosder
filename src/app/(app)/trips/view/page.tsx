import { TripView } from "@/components/trip-view";
import { Suspense } from "react";
import { Loading } from "@/components/load-states";

export const metadata = { title: "Trip" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TripView /></Suspense>;
}
