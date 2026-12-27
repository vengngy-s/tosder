import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { TripMap } from "@/components/trip-map";

export const metadata = { title: "Where everyone is" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TripMap /></Suspense>;
}
