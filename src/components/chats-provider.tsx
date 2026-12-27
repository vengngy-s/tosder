"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useState } from "react";
import { badgeWait, type Chat, listWait, myChats } from "@/lib/chat";
import { useSession } from "./session-provider";
import { usePolling } from "./use-polling";

type Value = { chats: Chat[] | null; failed: boolean; reload: () => Promise<void> };
const ChatsContext = createContext<Value>({ chats: null, failed: false, reload: async () => {} });

/** Knows about new messages everywhere in the app. It looks more often while the Messages page is open. */
export function ChatsProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.user_id : null;
  const path = usePathname().replace(/\/$/, "");
  const [state, setState] = useState<{ userId: string | null; chats: Chat[] | null; failed: boolean }>({ userId: null, chats: null, failed: false });
  const reload = useCallback(async () => {
    if (!userId) return;
    try { setState({ userId, chats: await myChats(), failed: false }); }
    catch { setState((old) => (old.userId === userId && old.chats ? old : { userId, chats: null, failed: true })); }
  }, [userId]);
  usePolling(reload, path === "/messages" ? listWait : badgeWait);
  const own = state.userId === userId ? state : { chats: null, failed: false };
  return <ChatsContext value={{ chats: own.chats, failed: own.failed, reload }}>{children}</ChatsContext>;
}
export const useChats = () => useContext(ChatsContext);

const useUnread = () => (useChats().chats ?? []).reduce((sum, { unread }) => sum + unread, 0);

/** A number on the Messages link. `UnreadText` says it to screen readers, after the link's name. */
export function UnreadBadge({ className = "" }: { className?: string }) {
  const count = useUnread();
  return count > 0 && <span aria-hidden className={`grid h-5 min-w-5 place-items-center rounded-full bg-[#c8372d] px-1.5 text-xs font-bold tabular-nums text-white ${className}`}>{count > 99 ? "99+" : count}</span>;
}
export function UnreadText() {
  const count = useUnread();
  return count > 0 && <span className="sr-only"> ({count > 99 ? "over 99" : count} new)</span>;
}
