import { CalendarDays, Coins, LogOut, Map, type LucideIcon, ShieldCheck, Trash2, UserPlus, UserX, WalletCards, Globe, Pencil } from "lucide-react";
import Link from "next/link";
import { clock, shortTime } from "@/lib/chat";
import { describe, type Notification } from "@/lib/notifications";

const icons: Record<Notification["type"], LucideIcon> = {
  joined: UserPlus, left: LogOut, removed: UserX, role: ShieldCheck, deleted: Trash2, renamed: Pencil, dates: CalendarDays, public: Globe, plan: Map, expense: WalletCards, payment: Coins,
};

/** One notification. `isNew` marks the ones this person hasn't seen before. */
export function NotificationRow({ note, isNew, short }: { note: Notification; isNew: boolean; short?: boolean }) {
  const { words, detail, href } = describe(note);
  const Icon = icons[note.type];
  const text = words.map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
  return (
    <li className={`relative flex items-start gap-4 px-4 py-4 sm:px-5 ${href ? "hover:bg-mist" : ""}`}>
      <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full ${isNew ? "bg-forest text-white" : "bg-mist text-muted"}`}><Icon size={19} /></span>
      <div className="min-w-0 flex-1">
        <p className="[overflow-wrap:anywhere]">{isNew && <span className="sr-only">New: </span>}{href ? <Link href={href} className="after:absolute after:inset-0">{text}</Link> : text}</p>
        {detail && <p className="text-muted [overflow-wrap:anywhere]">{detail}</p>}
      </div>
      <time dateTime={note.created_at} className="shrink-0 pt-0.5 text-sm text-muted">{short ? shortTime(note.created_at) : clock(note.created_at)}</time>
    </li>
  );
}
