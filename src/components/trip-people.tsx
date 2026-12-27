"use client";
import { LogOut, UserMinus, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { cancelInvitation, changeRole, type Invitation, inviteByEmail, loadPeople, makeJoinLink, type Member, removeMember, type Role, roleLabel, roles } from "@/lib/people";
import { getTripAccess, type Trip } from "@/lib/trips";
import { ConfirmButton } from "./confirm-button";
import { Field, Form, SelectField } from "./form";
import { Loading, LoadFailed } from "./load-states";
import { PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";
import { ShareLink } from "./share-link";
import { TripNotFound } from "./trip-not-found";
import { TripTabs } from "./trip-tabs";
import { useLoad } from "./use-load";

export function TripPeople() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <People id={id} userId={user.user_id} />}</RequireUser>;
}

async function load(id: string, userId: string) {
  const access = await getTripAccess(id, userId);
  return access && { ...access, ...(await loadPeople(id, access.trip.owner_id)) };
}

const card = "rounded-2xl border border-line bg-card p-5 sm:p-7";
const roleOptions = roles.map(({ value, label }) => <option key={value} value={value}>{label}</option>);

function People({ id, userId }: { id: string; userId: string }) {
  const router = useRouter();
  const result = useLoad(() => load(id, userId), `${id} ${userId}`);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="The people in this trip" retry={() => void result.reload()} />;
  if (!result.data) return <TripNotFound />;
  const { trip, isOwner, members, invitations } = result.data;
  return (
    <div className="space-y-6">
      <TripTabs id={trip.id} current="people" />
      <PageHeader title={trip.title}>{members.length === 1 ? "Only you, for now." : `${members.length} people in this trip.`}</PageHeader>
      <section className={card}>
        <h2 className="text-2xl font-bold">People</h2>
        <ul className="mt-4 divide-y divide-line">
          {members.map((member) => <Person key={member.user_id} trip={trip} member={member} isYou={member.user_id === userId} isOwner={isOwner} reload={result.reload} />)}
        </ul>
        {!isOwner && (
          <div className="mt-5 border-t border-line pt-5">
            <ConfirmButton label="Leave trip" className="btn btn-quiet gap-2 border border-line" title={`Leave ${trip.title}?`} text="You will no longer see this trip. Its expenses, and what you owe, stay as they are. To come back, you need a new invitation."
              confirm="Leave trip" action={async () => { await removeMember(trip.id, userId); router.push("/group-trips"); }}><LogOut size={18} aria-hidden />Leave trip</ConfirmButton>
          </div>
        )}
      </section>
      {isOwner && <EmailInvitations trip={trip} invitations={invitations.filter((item) => item.kind === "email")} reload={result.reload} />}
      {isOwner && <JoinLink trip={trip} link={invitations.find((item) => item.kind === "link")} reload={result.reload} />}
    </div>
  );
}

function Person({ trip, member, isYou, isOwner, reload }: { trip: Trip; member: Member; isYou: boolean; isOwner: boolean; reload: () => Promise<void> }) {
  const [state, setState] = useState<"saving" | "saved" | "failed" | null>(null);
  async function change(role: Role) {
    setState("saving");
    const saved = await changeRole(trip.id, member.user_id, role).then(() => true, () => false);
    await reload();
    setState(saved ? "saved" : "failed");
  }
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-mist font-display text-lg font-bold">{[...member.name][0]?.toUpperCase()}</span>
      <p className="min-w-0 flex-1 basis-36 break-words font-semibold">{member.name}{isYou && " (you)"}</p>
      {isOwner && member.role !== "owner" ? (
        <div className="flex gap-2">
          <select aria-label={`What ${member.name} can do`} value={member.role} disabled={state === "saving"} onChange={(event) => void change(event.target.value as Role)} className="h-11 rounded-lg border border-field bg-card px-3 text-base text-ink disabled:opacity-60">{roleOptions}</select>
          <ConfirmButton label={`Remove ${member.name}`} className="grid size-11 place-items-center rounded-lg border border-line hover:bg-mist" title={`Remove ${member.name}?`}
            text="They will no longer see this trip. Its expenses, and what they owe, stay as they are. The join link will stop working too, so make a new one if you need it."
            confirm="Remove" action={async () => { await removeMember(trip.id, member.user_id); await reload(); }}><UserMinus size={19} aria-hidden /></ConfirmButton>
        </div>
      ) : <span className="text-muted">{roleLabel(member.role)}</span>}
      {(state === "saving" || state === "saved") && <p role="status" className="w-full text-sm text-muted">{state === "saving" ? "Saving…" : "Saved"}</p>}
      {state === "failed" && <p role="alert" className="w-full text-danger">That didn&apos;t save. Check your connection and try again.</p>}
    </li>
  );
}

const until = (item: Invitation) => `${roleLabel(item.role)}. Works until ${formatDay(item.expires_at.slice(0, 10))}.`;

function EmailInvitations({ trip, invitations, reload }: { trip: Trip; invitations: Invitation[]; reload: () => Promise<void> }) {
  const [sent, setSent] = useState(0);
  return (
    <section className={card}>
      <h2 className="text-2xl font-bold">Invite by email</h2>
      <p className="mb-5 mt-1 max-w-[62ch] text-muted">You get a personal link to send them in any chat app. Only an account with that email can use it.</p>
      <Form key={sent} submit="Create invitation" action={async (values) => { await inviteByEmail(trip.id, values.email, values.role as Role); await reload(); setSent(sent + 1); }}>
        <div className="grid gap-4 sm:grid-cols-[1fr_13rem]">
          <Field label="Their email" name="email" type="email" autoComplete="off" required maxLength={254} />
          <SelectField label="What they can do" name="role">{roleOptions}</SelectField>
        </div>
      </Form>
      {invitations.length > 0 && (
        <>
          <h3 className="mt-7 text-lg font-bold">Waiting for an answer</h3>
          <ul className="mt-2 divide-y divide-line">
            {invitations.map((item) => (
              <li key={item.id} className="py-4">
                <div className="mb-2 flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="break-all font-semibold">{item.email}</p><p className="text-sm text-muted">{until(item)}</p></div>
                  <ConfirmButton label={`Cancel invitation for ${item.email}`} className="grid size-11 shrink-0 place-items-center rounded-lg border border-line hover:bg-mist" title="Cancel this invitation?"
                    text={`The link for ${item.email} will stop working.`} confirm="Cancel invitation" action={async () => { await cancelInvitation(item.id); await reload(); }}><X size={19} aria-hidden /></ConfirmButton>
                </div>
                <ShareLink token={item.token} label={`Link for ${item.email}`} title={trip.title} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function JoinLink({ trip, link, reload }: { trip: Trip; link?: Invitation; reload: () => Promise<void> }) {
  return (
    <section className={card}>
      <h2 className="text-2xl font-bold">Join link</h2>
      {trip.visibility === "private" ? (
        <p className="mt-1 max-w-[62ch] text-muted">
          One link for everyone, such as a family chat. Private trips don&apos;t have one. To use it, <Link href={`/trips/edit?id=${trip.id}`} className="font-semibold text-link underline">edit the trip</Link> and choose Invite Only.
        </p>
      ) : link ? (
        <>
          <p className="mb-4 mt-1 max-w-[62ch] text-muted">Anyone who has this link can join, so share it only with people you know. {until(link)}</p>
          <ShareLink token={link.token} label="Join link" title={trip.title} />
          <div className="mt-4">
            <ConfirmButton label="Turn off join link" className="btn btn-quiet border border-line" title="Turn off the join link?" text="Nobody new can join with it. People who already joined stay in the trip."
              confirm="Turn off" action={async () => { await cancelInvitation(link.id); await reload(); }}>Turn off</ConfirmButton>
          </div>
        </>
      ) : (
        <>
          <p className="mb-5 mt-1 max-w-[62ch] text-muted">One link for everyone, such as a family chat. Anyone who has it can join, until you turn it off or 30 days pass.</p>
          <Form submit="Create join link" action={async (values) => { await makeJoinLink(trip.id, values.role as Role); await reload(); }}>
            <SelectField label="What they can do" name="role">{roleOptions}</SelectField>
          </Form>
        </>
      )}
    </section>
  );
}
