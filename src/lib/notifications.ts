import { formatDates } from "./dates";
import { db } from "./db";
import { formatMoney } from "./money";

type Common = { id: string; trip_id: string; title: string; actor: string | null; unread: boolean; created_at: string; open: boolean };
type Kinds = {
  joined: object; left: object; removed: object; deleted: object; public: object;
  role: { role: "editor" | "viewer" };
  renamed: { before: string; after: string };
  dates: { start: string | null; end: string | null };
  plan: { name: string; items: string[]; change: "added" | "changed" | "removed" };
  expense: { name: string; change: "added" | "changed" | "deleted"; amount: number; currency: string; share: number; paid: boolean };
  payment: { change: "added" | "deleted"; amount: number; currency: string; you_paid: boolean; other: string };
};
export type Notification = { [Kind in keyof Kinds]: Common & { type: Kind; data: Kinds[Kind] } }[keyof Kinds];

const pageSize = 30;
export async function listNotifications(before?: string, most = pageSize) {
  const { data, error } = await db.rpc("my_notifications", { most, ...(before && { before }) });
  if (error) throw error;
  const list = data as unknown as Notification[];
  return { list, more: list.length === most };
}
export async function notificationCount() {
  const { data, error } = await db.rpc("notification_count");
  if (error) throw error;
  return data as unknown as number;
}
export async function readNotifications(upto: string) {
  const { error } = await db.rpc("read_notifications", { upto });
  if (error) throw error;
}

/** Puts the newest page over what is on screen. Earlier pages stay; what the newest page no longer has is gone. */
export function withNewest(old: Notification[], newest: { list: Notification[]; more: boolean }) {
  const last = newest.list.at(-1);
  if (!newest.more || !last) return newest.list;
  const ids = new Set(newest.list.map(({ id }) => id));
  return [...newest.list, ...old.filter(({ id, created_at }) => created_at < last.created_at && !ids.has(id))];
}

export type Choices = { notify_messages: boolean; notify_trip_changes: boolean; notify_expenses: boolean };
export async function loadChoices(userId: string) {
  const { data, error } = await db.from("user_preferences").select("notify_messages,notify_trip_changes,notify_expenses").eq("user_id", userId).single();
  if (error) throw error;
  return data as Choices;
}
export async function saveChoices(userId: string, choices: Partial<Choices>) {
  const { error } = await db.from("user_preferences").update(choices).eq("user_id", userId);
  if (error) throw error;
}

/** Text with names in bold: every second part is a name. */
type Words = string[];
const say = (texts: TemplateStringsArray, ...names: string[]): Words => texts.flatMap((text, index) => (index < names.length ? [text, names[index]] : [text]));

/** What a notification says, a second line for details, and the page it opens. */
export function describe(note: Notification): { words: Words; detail?: string; href: string | null } {
  const who = note.actor ?? "Someone";
  const { title } = note;
  const to = (page: string) => (note.open ? `/trips/${page}?id=${note.trip_id}` : null);
  switch (note.type) {
    case "joined": return { words: say`${who} joined ${title}.`, href: to("people") };
    case "left": return { words: say`${who} left ${title}.`, href: to("people") };
    case "removed": return { words: say`${who} removed you from ${title}.`, href: null };
    case "deleted": return { words: say`${who} deleted ${title}.`, href: null };
    case "public": return { words: say`${who} made ${title} public.`, detail: "Anyone can now find it in Explore.", href: to("view") };
    case "role": return { words: note.data.role === "editor" ? say`${who} lets you edit ${title}.` : say`${who} changed what you can do in ${title}.`, detail: note.data.role === "editor" ? undefined : "You can view it, but not edit it.", href: to("view") };
    case "renamed": return { words: say`${who} renamed ${note.data.before} to ${note.data.after}.`, href: to("view") };
    case "dates": return { words: note.data.start ? say`${who} changed the dates of ${title}.` : say`${who} removed the dates of ${title}.`, detail: note.data.start ? formatDates(note.data.start, note.data.end) : undefined, href: to("view") };
    case "plan": {
      const { name, items, change } = note.data;
      const words = items.length > 1 ? say`${who} made ${String(items.length)} changes to the plan of ${title}.`
        : change === "added" ? say`${who} added ${name} to the plan of ${title}.` : change === "removed" ? say`${who} removed ${name} from the plan of ${title}.` : say`${who} changed ${name} in the plan of ${title}.`;
      return { words, detail: items.length > 1 ? `Last one: ${name}` : undefined, href: to("itinerary") };
    }
    case "expense": {
      const { name, change, amount, currency, share, paid } = note.data;
      const verb = { added: "added", changed: "changed", deleted: "deleted" }[change];
      const mine = share > 0 ? `Your share is ${formatMoney(share, currency)}.` : "You have no share.";
      return { words: [...say`${who}`.slice(0, 2), ` ${verb} `, name, " in ", title, "."], detail: change === "deleted" ? `It was ${formatMoney(amount, currency)}.` : `${formatMoney(amount, currency)}${paid ? ", paid by you" : ""}. ${mine}`, href: to("budget") };
    }
    case "payment": {
      const { change, amount, currency, you_paid, other } = note.data;
      const start = change === "added" ? " recorded that " : " deleted the record that ";
      const same = other === who;
      const money = formatMoney(amount, currency);
      return { words: ["", who, you_paid ? `${start}you paid ${same ? "them" : ""}` : `${start}${same ? "they" : ""}`, same ? "" : other, you_paid ? ` ${money} back in ` : ` paid you ${money} back in `, title, "."], href: to("budget") };
    }
  }
}
