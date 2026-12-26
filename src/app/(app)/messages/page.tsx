import { MessageCircle } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { SignedIn } from "@/components/signed-in";

export const metadata = { title: "Messages" };

export default function MessagesPage() {
  return (
    <SignedIn>
      <PageHeader title="Messages">One conversation for each group trip.</PageHeader>
      <EmptyState icon={MessageCircle} title="No conversations yet">Each group trip will have its own chat here.</EmptyState>
    </SignedIn>
  );
}
