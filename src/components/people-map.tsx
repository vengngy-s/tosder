"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as LiveMap, Marker } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import { asset } from "@/lib/asset";
import type { Place } from "@/lib/location";

type Library = typeof import("maplibre-gl");

/** Everyone who shares their place, on one map. The library is large, so it loads only here. The map comes from OpenFreeMap. */
export default function PeopleMap({ places, userId }: { places: Place[]; userId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<{ library: Library; map: LiveMap } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const markers = useRef(new Map<string, Marker>());
  const latest = useRef(places);

  const showEveryone = useCallback((library: Library, map: LiveMap, animate = true) => {
    const bounds = new library.LngLatBounds();
    for (const { lat, lng } of latest.current) bounds.extend([lng, lat]);
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: { top: 85, bottom: 40, left: 80, right: 80 }, maxZoom: 15, animate });
  }, []);

  useEffect(() => {
    let map: LiveMap | undefined;
    let gone = false;
    const pins = markers.current;
    import("maplibre-gl").then((library) => {
      if (gone) return;
      library.setWorkerUrl(asset("/map-worker.js"));
      const [first] = latest.current;
      map = new library.Map({ container: box.current!, style: "https://tiles.openfreemap.org/styles/liberty", center: first ? [first.lng, first.lat] : [104.9, 12.5], zoom: 13, attributionControl: { compact: true } });
      map.addControl(new library.NavigationControl({ showCompass: false }));
      map.once("load", () => setStatus("ready"));
      map.on("error", ({ error }) => { console.warn("The map had a problem.", error); setStatus((old) => (old === "ready" ? old : "failed")); });
      showEveryone(library, map, false);
      setTool({ library, map });
    }).catch((error) => { console.warn("The map did not start.", error); if (!gone) setStatus("failed"); });
    return () => { gone = true; pins.clear(); map?.remove(); };
  }, [showEveryone]);

  useEffect(() => {
    latest.current = places;
    if (!tool) return;
    const { library, map } = tool;
    const here = new Set(places.map(({ user_id }) => user_id));
    let changed = false;
    for (const [id, marker] of markers.current) if (!here.has(id)) { marker.remove(); markers.current.delete(id); changed = true; }
    for (const { user_id, name, lat, lng } of places) {
      const known = markers.current.get(user_id);
      if (known) { known.setLngLat([lng, lat]); continue; }
      const pin = document.createElement("div");
      pin.className = `person-pin${user_id === userId ? " person-pin-me" : ""}`;
      pin.textContent = user_id === userId ? "You" : name;
      markers.current.set(user_id, new library.Marker({ element: pin, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map));
      changed = true;
    }
    if (changed) showEveryone(library, map);
  }, [places, userId, tool, showEveryone]);

  return (
    <div className="relative h-[52dvh] min-h-72 overflow-hidden rounded-2xl border border-line bg-mist lg:h-[68dvh]" data-map={status}>
      <div ref={box} role="region" aria-label="Map" className="size-full text-black" />
      {status !== "ready" && <p role="status" className="absolute inset-x-4 top-4 mx-auto w-fit rounded-xl bg-card px-4 py-2 text-center font-semibold shadow">{status === "loading" ? "Loading the map…" : "The map didn't load. The list below still works."}</p>}
      {tool && places.length > 1 && <button type="button" onClick={() => showEveryone(tool.library, tool.map)} className="btn btn-quiet absolute bottom-10 left-3 border border-line bg-card shadow">Show everyone</button>}
    </div>
  );
}
