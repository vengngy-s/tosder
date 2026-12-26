import { TripList } from "@/components/trip-list";

export const metadata = { title: "My Trips" };

export default function Page() {
  return <TripList kind="mine" />;
}
