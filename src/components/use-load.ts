"use client";
import { useCallback, useEffect, useState } from "react";

type State<T> = { status: "loading" } | { status: "failed" } | { status: "ready"; data: T };

/** Loads data when `key` changes. `reload` fetches again while the current data stays on screen. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<State<T> & { key: string }>({ status: "loading", key });
  // `load` is a new function on every render, so `key` decides when to fetch.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => load(), [key]);
  useEffect(() => {
    let active = true;
    run().then((data) => { if (active) setState({ status: "ready", data, key }); },
      (error) => { console.warn("Loading failed.", error); if (active) setState({ status: "failed", key }); });
    return () => { active = false; };
  }, [run, key]);
  const reload = useCallback(async () => {
    try { setState({ status: "ready", data: await run(), key }); }
    catch { setState((current) => (current.status === "ready" ? current : { status: "failed", key })); }
  }, [run, key]);
  const current: State<T> = state.key === key ? state : { status: "loading" };
  return { ...current, reload };
}
