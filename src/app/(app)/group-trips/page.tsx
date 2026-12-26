import { TripList } from "@/components/trip-list";

export const metadata = { title: "Group Trips" };

export default function Page() {
  return <TripList kind="group" />;
}
