"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { countryName } from "@/lib/countries";
import { formatDates } from "@/lib/dates";
import { UserError } from "@/lib/errors";
import { answerInvitation, type InvitationCard, myInvitations } from "@/lib/people";
import { confirmEmail, sendConfirmationCode } from "@/lib/session";
import { useChats } from "./chats-provider";
import { Field, Form } from "./form";
import { TripCover } from "./trip-cover";

export type Waiting = Awaited<ReturnType<typeof myInvitations>>;
/** Never fails, so trips still show when invitations can't load. */
export const loadInvitations = () => myInvitations().catch((error): Waiting => { console.warn("Invitations didn't load.", error); return { waiting: 0, invitations: [] }; });

export function InvitedTrip({ card, children }: { card: InvitationCard; children: React.ReactNode }) {
  const places = card.destinations.map((item) => item.name).join(" → ") || countryName(card.country_code);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      <TripCover trip={{ ...card, id: card.trip_id }} className="h-44 w-full" />
      <div className="p-5 sm:p-6">
        <p className="text-muted"><strong className="text-ink">{card.inviter}</strong> invited you to</p>
        <h3 className="break-words text-2xl font-bold">{card.title}</h3>
        <p className="mt-1">{formatDates(card.start_date, card.end_date)}</p>
        {places && <p className="mt-1 line-clamp-2 text-muted">{places}</p>}
        <p className="mt-3 text-sm text-muted">{card.people === 1 ? "1 person" : `${card.people} people`} in this trip. {card.role === "editor" ? "You can view and edit it." : "You can view it, but not edit it."}</p>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function AnswerButtons({ from, onDecline }: { from: Parameters<typeof answerInvitation>[0]; onDecline?: () => void }) {
  const router = useRouter();
  const { reload } = useChats();
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  async function answer(accept: boolean) {
    setState({ busy: true });
    try {
      const trip = await answerInvitation(from, accept);
      void reload(); // The number on the bell counts invitations.
      if (accept) router.push(`/trips/view?id=${trip}`);
      else onDecline?.();
    } catch (error) {
      setState({ error: error instanceof UserError ? error.message : "That didn't work. Check your connection and try again." });
    }
  }
  return (
    <>
      {state.error && <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-danger">{state.error}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={state.busy} onClick={() => void answer(true)} className="btn btn-primary flex-1 disabled:opacity-60">{state.busy ? "Please wait…" : "Join trip"}</button>
        {onDecline && <button type="button" disabled={state.busy} onClick={() => void answer(false)} className="btn btn-quiet border border-line disabled:opacity-60">Decline</button>}
      </div>
    </>
  );
}

/** Shows nothing when nobody has invited this person. */
export function Invitations({ list, email, reload }: { list: Waiting; email: string; reload: () => Promise<void> }) {
  const [sent, setSent] = useState(false);
  if (!list.waiting && !list.invitations.length) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-4 text-2xl font-bold">Invitations</h2>
      {list.waiting > 0 ? (
        <div className="max-w-xl rounded-2xl border border-line bg-card p-5 sm:p-6">
          <p className="font-semibold">Someone invited you to {list.waiting === 1 ? "a trip" : `${list.waiting} trips`}.</p>
          <p className="mb-5 mt-1 text-muted">Open the link they sent you, or confirm that <strong className="break-all">{email}</strong> is yours to see it here.</p>
          {sent ? (
            <Form submit="Confirm email" action={async (values) => { await confirmEmail(email, values.code); await reload(); }}>
              <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="6 digits" required maxLength={6} hint="We sent it to your email. Check your spam folder too." />
            </Form>
          ) : <Form submit="Email me a code" action={async () => { await sendConfirmationCode(email); setSent(true); }}>{null}</Form>}
        </div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {list.invitations.map((card) => <li key={card.id}><InvitedTrip card={card}><AnswerButtons from={{ invitation: card.id }} onDecline={() => void reload()} /></InvitedTrip></li>)}
        </ul>
      )}
    </section>
  );
}
