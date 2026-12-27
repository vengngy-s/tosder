"use client";
import { MapPin } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { clock } from "@/lib/chat";
import { currentSpot, refused, shareLocation, type Spot, stopSharing, toSpot, worthSending } from "@/lib/location";
import { beforeSignOut } from "@/lib/session";
import { useSession } from "./session-provider";

/** The trips this device shares a location with, and when each one ends. */
type Sharing = Record<string, string>;
type Value = { sharing: Sharing; error: string | null; start: (trip: string, minutes: number) => Promise<void>; stop: (trip?: string) => Promise<void> };
const LocationContext = createContext<Value>({ sharing: {}, error: null, start: async () => {}, stop: async () => {} });
export const useLocationSharing = () => useContext(LocationContext);

const key = "tosder.sharing";
const current = (sharing: Sharing) => Object.fromEntries(Object.entries(sharing).filter(([, until]) => Date.parse(until) > Date.now()));
function remembered(userId: string): Sharing {
  try { const saved = JSON.parse(localStorage.getItem(key) ?? "null"); return saved?.userId === userId ? current(saved.sharing) : {}; } catch { return {}; }
}
function remember(userId: string, sharing: Sharing) {
  try { if (Object.keys(sharing).length) localStorage.setItem(key, JSON.stringify({ userId, sharing })); else localStorage.removeItem(key); } catch { /* Private browsing: sharing pauses when the page closes. */ }
}

/** Sends this device's place while someone shares it. It works on every page, but only while Tosder is on screen. */
export function LocationProvider({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const userId = session.status === "signed-in" ? session.user.user_id : null;
  const [state, setState] = useState<{ userId: string | null; sharing: Sharing }>({ userId: null, sharing: {} });
  const [error, setError] = useState<string | null>(null);
  const sharing = useMemo(() => (state.userId === userId ? state.sharing : {}), [state, userId]);
  const latest = useRef(sharing);
  useEffect(() => { latest.current = sharing; }, [sharing]);

  const change = useCallback((next: Sharing) => {
    if (!userId) return;
    latest.current = next;
    remember(userId, next);
    setState({ userId, sharing: next });
  }, [userId]);
  const drop = useCallback((trip: string) => change(Object.fromEntries(Object.entries(latest.current).filter(([id]) => id !== trip))), [change]);

  // Sharing goes on after a reload, until the time the person chose.
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => { const saved = remembered(userId); if (Object.keys(saved).length) change(saved); });
    return () => clearTimeout(timer);
  }, [userId, change]);

  const start = useCallback(async (trip: string, minutes: number) => {
    const until = await shareLocation(trip, await currentSpot(), minutes);
    setError(null);
    if (until) change({ ...latest.current, [trip]: until });
  }, [change]);
  const stop = useCallback(async (trip?: string) => {
    await stopSharing(trip);
    if (trip) drop(trip); else change({});
    setError(null);
  }, [change, drop]);

  const on = Object.keys(sharing).length > 0;
  useEffect(() => {
    if (!on) return;
    let watch: number | undefined;
    let spot: Spot | null = null;
    let last: (Spot & { at: number }) | null = null;
    let busy = false;
    const inView = () => document.visibilityState === "visible";
    const send = async () => {
      if (!spot || busy || !inView() || !worthSending(last, spot, Date.now())) return;
      busy = true;
      const sent = spot;
      try {
        for (const trip of Object.keys(latest.current)) if (!(await shareLocation(trip, sent))) drop(trip);
        last = { ...sent, at: Date.now() };
      } catch (reason) { console.warn("Sending the location failed.", reason); }
      busy = false;
    };
    const follow = () => {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      spot = null; // After a pause, the old place may be wrong.
      watch = navigator.geolocation.watchPosition((position) => { spot = toSpot(position); setError(null); void send(); }, ({ code }) => { if (code === 1) setError(refused); }, { enableHighAccuracy: true, maximumAge: 5_000 });
    };
    const wake = () => { if (inView()) follow(); };
    follow();
    document.addEventListener("visibilitychange", wake);
    const timer = setInterval(() => {
      const left = current(latest.current);
      if (Object.keys(left).length !== Object.keys(latest.current).length) change(left);
      void send();
    }, 5_000);
    const leave = () => stopSharing();
    beforeSignOut.add(leave);
    return () => {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      document.removeEventListener("visibilitychange", wake);
      clearInterval(timer);
      beforeSignOut.delete(leave);
    };
  }, [on, change, drop]);

  const value = useMemo(() => ({ sharing, error, start, stop }), [sharing, error, start, stop]);
  return <LocationContext value={value}>{children}</LocationContext>;
}

/** On every page while sharing, so nobody forgets it's on. */
export function SharingBar() {
  const { sharing, error, stop } = useLocationSharing();
  const [failed, setFailed] = useState(false);
  const ends = Object.values(sharing).sort().at(-1);
  if (!ends) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 bg-forest px-4 py-1 text-center text-white">
      <p className="flex items-center gap-2"><MapPin size={18} className="shrink-0" aria-hidden />{failed ? "Stopping didn't work. Check your connection." : error ? "Sharing is on, but your phone hides where you are." : `Sharing your location until ${clock(ends)}`}</p>
      <button type="button" aria-label="Stop sharing" onClick={() => { setFailed(false); stop().catch(() => setFailed(true)); }} className="min-h-11 px-1 font-bold underline">Stop</button>
    </div>
  );
}
