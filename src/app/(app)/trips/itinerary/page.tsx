import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { TripPlan } from "@/components/trip-plan";

export const metadata = { title: "Daily plan" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TripPlan /></Suspense>;
}
