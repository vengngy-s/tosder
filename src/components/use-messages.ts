"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { chatWait, deleteMessage, loadChanges, loadMessages, markRead, mergeMessages, type Message, sendMessage } from "@/lib/chat";
import { UserError } from "@/lib/errors";
import { usePolling } from "./use-polling";

type State = { status: "loading" | "failed" | "ready"; list: Message[]; more: boolean; offline: boolean; error?: string };
const start: State = { status: "loading", list: [], more: false, offline: false };

/** One trip's messages. It keeps looking for new ones, and marks them as read while they are on screen. */
export function useMessages(tripId: string, userId: string, onRead: () => Promise<void>) {
  const [state, setState] = useState(start);
  // What the next look starts from. State alone would be a step behind inside a running request.
  const list = useRef<Message[]>([]);
  const loaded = useRef(false);
  const read = useRef("");
  const running = useRef<Promise<void> | null>(null);

  const apply = useCallback((next: Message[], changes: Partial<State> = {}) => {
    const changed = next !== list.current;
    list.current = next;
    setState((old) => (!changed && Object.entries(changes).every(([key, value]) => old[key as keyof State] === value) ? old : { ...old, ...changes, list: next }));
  }, []);

  const look = useCallback(async () => {
    try {
      if (loaded.current) apply(mergeMessages(list.current, await loadChanges(tripId, list.current)), { offline: false });
      else {
        const { list: newest, more } = await loadMessages(tripId);
        loaded.current = true;
        apply(mergeMessages(list.current, newest), { status: "ready", more, offline: false });
      }
      const latest = list.current.findLast((message) => !message.state)?.created_at;
      if (latest && latest !== read.current && document.visibilityState === "visible") {
        await markRead(tripId, latest);
        read.current = latest;
        await onRead();
      }
    } catch (error) {
      console.warn("Looking for messages failed.", error);
      apply(list.current, loaded.current ? { offline: true } : { status: "failed" });
    }
  }, [tripId, apply, onRead]);
  /** Never two at once. */
  const refresh = useCallback(() => (running.current ??= look().finally(() => { running.current = null; })), [look]);
  usePolling(refresh, chatWait);

  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const deliver = useCallback(async (message: Message) => {
    apply(mergeMessages(list.current, [{ ...message, state: "sending" }]), { error: undefined });
    try {
      await sendMessage(tripId, message);
      await running.current;
      if (alive.current) await refresh();
    } catch (error) {
      apply(mergeMessages(list.current, [{ ...message, state: "failed" }]), { error: error instanceof UserError ? error.message : undefined });
    }
  }, [tripId, apply, refresh]);
  const send = (body: string) => { const now = new Date().toISOString(); return deliver({ id: crypto.randomUUID(), sender_id: userId, body, created_at: now, changed_at: now, deleted_at: null }); };
  const discard = (id: string) => apply(list.current.filter((message) => message.id !== id), { error: undefined });
  const remove = async (id: string) => { await deleteMessage(id); await running.current; await refresh(); };
  const older = async () => {
    const { list: earlier, more } = await loadMessages(tripId, list.current[0]?.created_at);
    apply(mergeMessages(list.current, earlier), { more });
  };
  return { ...state, refresh, send, retry: deliver, discard, remove, older };
}
