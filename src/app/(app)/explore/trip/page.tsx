import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { PublicTrip } from "@/components/public-trip";

export const metadata = { title: "Public trip" };

export default function Page() {
  return <Suspense fallback={<Loading />}><PublicTrip /></Suspense>;
}
