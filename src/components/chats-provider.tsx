"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useState } from "react";
import { badgeWait, type Chat, listWait, myChats } from "@/lib/chat";
import { notificationCount } from "@/lib/notifications";
import { useSession } from "./session-provider";
import { usePolling } from "./use-polling";

/** `alerts` is the number on the bell. */
type Value = { chats: Chat[] | null; alerts: number; failed: boolean; reload: () => Promise<void> };
const ChatsContext = createContext<Value>({ chats: null, alerts: 0, failed: false, reload: async () => {} });

/** Knows about new messages and notifications everywhere in the app. It looks more often while the Messages page is open. */
export function ChatsProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.user_id : null;
  const path = usePathname().replace(/\/$/, "");
  const [state, setState] = useState<{ userId: string | null; chats: Chat[] | null; alerts: number; failed: boolean }>({ userId: null, chats: null, alerts: 0, failed: false });
  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const [chats, alerts] = await Promise.all([myChats(), notificationCount()]);
      setState({ userId, chats, alerts, failed: false });
    } catch { setState((old) => (old.userId === userId && old.chats ? old : { userId, chats: null, alerts: 0, failed: true })); }
  }, [userId]);
  usePolling(reload, path === "/messages" ? listWait : badgeWait);
  const own = state.userId === userId ? state : { chats: null, alerts: 0, failed: false };
  return <ChatsContext value={{ chats: own.chats, alerts: own.alerts, failed: own.failed, reload }}>{children}</ChatsContext>;
}
export const useChats = () => useContext(ChatsContext);

/** The navigation links that carry a number. */
type Counted = "/messages" | "/notifications";
export const isCounted = (href: string): href is Counted => href === "/messages" || href === "/notifications";
function useUnread(link: Counted) {
  const { chats, alerts } = useChats();
  return link === "/notifications" ? alerts : (chats ?? []).reduce((sum, { unread }) => sum + unread, 0);
}

/** A number on a link. `UnreadText` says it to screen readers, after the link's name. */
export function UnreadBadge({ link, className = "" }: { link: Counted; className?: string }) {
  const count = useUnread(link);
  return count > 0 && <span aria-hidden className={`grid h-5 min-w-5 place-items-center rounded-full bg-[#c8372d] px-1.5 text-xs font-bold tabular-nums text-white ${className}`}>{count > 99 ? "99+" : count}</span>;
}
export function UnreadText({ link }: { link: Counted }) {
  const count = useUnread(link);
  return count > 0 && <span className="sr-only"> ({count > 99 ? "over 99" : count} new)</span>;
}
