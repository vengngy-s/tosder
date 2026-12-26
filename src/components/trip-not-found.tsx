import { Luggage } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "./page-parts";

export function TripNotFound() {
  return (
    <EmptyState icon={Luggage} title="Trip not found" action={<Link href="/trips" className="btn btn-primary">Go to My Trips</Link>}>
      It may have been deleted, or you may not have access to it.
    </EmptyState>
  );
}
