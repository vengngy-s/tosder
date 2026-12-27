import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { TripPeople } from "@/components/trip-people";

export const metadata = { title: "People" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TripPeople /></Suspense>;
}
