"use client";
import { MailX } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { keepInvitation, seeInvitation } from "@/lib/people";
import { signOut } from "@/lib/session";
import { AnswerButtons, InvitedTrip } from "./invitations";
import { Loading, LoadFailed } from "./load-states";
import { EmptyState, PageHeader } from "./page-parts";
import { useSession } from "./session-provider";
import { useLoad } from "./use-load";

const onHash = (change: () => void) => { window.addEventListener("hashchange", change); return () => window.removeEventListener("hashchange", change); };

export function JoinTrip() {
  const secret = useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => null);
  const session = useSession();
  if (secret === null || session.status === "loading") return <Loading />;
  if (session.status === "failed") return <LoadFailed what="Your account" retry={() => void session.reload()} />;
  return <Opened key={secret} secret={secret} userId={session.status === "signed-in" ? session.user.user_id : null} />;
}

function Opened({ secret, userId }: { secret: string; userId: string | null }) {
  const result = useLoad(() => seeInvitation(secret), `${secret} ${userId}`);
  const [declined, setDeclined] = useState(false);
  useEffect(() => { if (userId) keepInvitation(null); }, [userId]);
  if (declined) return <EmptyState icon={MailX} title="Invitation declined" action={<Link href="/dashboard" className="btn btn-primary">Go to Dashboard</Link>}>You won&apos;t join this trip.</EmptyState>;
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="This invitation" retry={() => void result.reload()} />;
  const card = result.data;
  if (card.state === "closed") {
    return <EmptyState icon={MailX} title="This invitation no longer works" action={<Link href={userId ? "/dashboard" : "/"} className="btn btn-primary">Go to Tosder</Link>}>It may have been used, cancelled or timed out. Ask the trip owner for a new one.</EmptyState>;
  }
  const remember = () => keepInvitation(secret);
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="You're invited" />
      <InvitedTrip card={card}>
        {card.state === "joined" ? (
          <><p className="mb-4 font-semibold">You are already in this trip.</p><Link href={`/trips/view?id=${card.trip_id}`} className="btn btn-primary w-full">Open trip</Link></>
        ) : card.state === "other_email" ? (
          <>
            <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-danger">This invitation is for {card.email}. Sign in with that email, or ask {card.inviter} to invite the one you use.</p>
            <button type="button" onClick={() => { remember(); void signOut(); }} className="btn btn-quiet w-full border border-line">Sign out and use another account</button>
          </>
        ) : userId ? <AnswerButtons from={{ secret }} onDecline={() => { setDeclined(true); }} /> : (
          <>
            {card.email && <p className="mb-4">Use the email <strong>{card.email}</strong>.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/sign-up" onClick={remember} className="btn btn-primary">Create an account</Link>
              <Link href="/sign-in" onClick={remember} className="btn btn-quiet border border-line">Sign in</Link>
            </div>
          </>
        )}
      </InvitedTrip>
    </div>
  );
}
