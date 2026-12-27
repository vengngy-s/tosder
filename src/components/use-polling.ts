"use client";
import { useEffect } from "react";

/**
 * Runs now, and again after each wait, while the page is in view. `wait` gets the time since the person last touched
 * the page; null means stop until they do. Pass functions that keep their identity.
 */
export function usePolling(run: () => Promise<void>, wait: (idle: number) => number | null) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let touched = Date.now();
    let [ended, waiting] = [false, false];
    const inView = () => document.visibilityState === "visible";
    const look = async () => {
      clearTimeout(timer);
      waiting = false;
      await run();
      if (ended || waiting) return;
      const next = inView() ? wait(Date.now() - touched) : null;
      clearTimeout(timer); // Another look may have started meanwhile.
      if (next === null) waiting = true;
      else timer = setTimeout(() => void look(), next);
    };
    const wake = () => { if (inView()) { touched = Date.now(); void look(); } };
    const touch = () => { touched = Date.now(); if (waiting && inView()) void look(); };
    const hide = () => { if (inView()) wake(); else { clearTimeout(timer); waiting = true; } };
    void look();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("online", wake);
    for (const name of ["pointerdown", "keydown", "scroll"]) window.addEventListener(name, touch, { passive: true });
    return () => {
      ended = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("online", wake);
      for (const name of ["pointerdown", "keydown", "scroll"]) window.removeEventListener(name, touch);
    };
  }, [run, wait]);
}
