import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { TravellerPage } from "@/components/traveller-page";

export const metadata = { title: "Traveller" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TravellerPage /></Suspense>;
}
