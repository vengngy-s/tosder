import { EditTrip } from "@/components/trip-form";
import { Suspense } from "react";
import { Loading } from "@/components/load-states";

export const metadata = { title: "Edit trip" };

export default function Page() {
  return <Suspense fallback={<Loading />}><EditTrip /></Suspense>;
}
