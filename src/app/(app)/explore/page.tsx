import { PageHeader } from "@/components/page-parts";
import { PublicTrips } from "@/components/public-trips";

export const metadata = { title: "Explore" };

/** Public: visitors can browse without an account. */
export default function ExplorePage() {
  return (
    <>
      <PageHeader title="Explore">Routes and ideas published by other travellers.</PageHeader>
      <PublicTrips />
    </>
  );
}
