"use client";
import { useEffect, useRef, useState } from "react";
import { UserError } from "@/lib/errors";
import { loadFile } from "@/lib/files";

/** An address for a file's bytes, once the element with `ref` comes near the screen. `local` is a file not sent yet. */
export function useFile<E extends HTMLElement>(id: string, small: boolean, local?: Blob) {
  const ref = useRef<E>(null);
  const [near, setNear] = useState(false);
  const [tries, setTries] = useState(0);
  const [state, setState] = useState<{ url?: string; error?: string }>({});
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: "300px" });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let url: string | undefined;
    let gone = false;
    (local ? Promise.resolve(local) : loadFile(id, small)).then(
      (blob) => { if (!gone) { url = URL.createObjectURL(blob); setState({ url }); } },
      (error) => { if (!gone) setState({ error: error instanceof UserError ? error.message : "This didn't load." }); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [near, id, small, local, tries]);
  return { ref, ...state, retry: () => { setState({}); setTries(tries + 1); } };
}
