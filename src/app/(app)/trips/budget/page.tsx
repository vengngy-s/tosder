import { Suspense } from "react";
import { Loading } from "@/components/load-states";
import { TripBudget } from "@/components/trip-budget";

export const metadata = { title: "Budget" };

export default function Page() {
  return <Suspense fallback={<Loading />}><TripBudget /></Suspense>;
}
