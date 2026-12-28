"use client";
import { useState } from "react";
import { chosenPhoto, type Photo, tripPhoto } from "@/lib/photos";
import type { Trip } from "@/lib/trips";
import { useFile } from "./use-file";

const palettes = [
  { sky: "#bfe3f2", sun: "#ffe08a", far: "#7fb0c9", near: "#4d8f7c", ground: "#8dbb58" },
  { sky: "#ffd9b8", sun: "#ff8f5a", far: "#c98a8f", near: "#7c5f86", ground: "#4f4a78" },
  { sky: "#c9ecf0", sun: "#fff2b0", far: "#6fc0cf", near: "#2f97b5", ground: "#f0dcae" },
  { sky: "#dcebc9", sun: "#ffd45e", far: "#93bd84", near: "#4f8f5c", ground: "#2f6d4b" },
  { sky: "#1f3560", sun: "#f6efd4", far: "#33548a", near: "#264273", ground: "#182c50" },
];

/** A landscape drawn from the trip's ID. It shows while the photo loads, or when there is none. */
function Drawing({ id }: { id: string }) {
  const seed = parseInt(id.replace(/-/g, "").slice(-6), 16) || 0;
  const { sky, sun, far, near, ground } = palettes[seed % palettes.length];
  const shift = (seed >> 4) % 90;
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className="size-full" aria-hidden>
      <path fill={sky} d="M0 0h400v180H0z" />
      <circle cx={90 + shift * 2.4} cy="64" r="26" fill={sun} />
      <path fill={far} d={`M0 ${104 - shift / 6}q60-44 120-8 50-${40 + shift / 3} 130 4 60-34 150-6v90H0z`} />
      <path fill={near} d={`M0 ${132 - shift / 9}q90-36 180-4 100-30 220 2v60H0z`} />
      <path fill={ground} d="M0 150q200-16 400 0v30H0z" />
      <path fill="#fff" opacity=".75" d={`M${170 + shift / 2} 148q-14 8 2 14t-22 18h44q0-12 4-18t-16-14z`} />
    </svg>
  );
}

/** `sizes` says how wide the photo is shown, so the browser fetches no more than it needs. */
export function PlacePhoto({ photo, sizes, className = "", children }: { photo: Photo; sizes: string; className?: string; children?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <>
      {/* Plain img: a static site has no server to resize images, and Wikimedia already does. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.sizes[Math.min(1, photo.sizes.length - 1)].src} srcSet={photo.sizes.map(({ src, width }) => `${src} ${width}w`).join(", ")} sizes={sizes}
        alt={photo.place} loading="lazy" decoding="async" onError={() => setFailed(true)} className={`object-cover ${className}`} />
      {children}
    </>
  );
}

type Props = {
  trip: Pick<Trip, "id" | "title" | "country_code"> & Partial<Pick<Trip, "cover_photo" | "cover_file">> & { destinations?: Pick<Trip["destinations"][number], "name" | "country_code">[] };
  sizes?: string; credit?: boolean; className?: string;
};

/** The cover someone chose, or else the photo that fits the trip best. */
export function TripCover({ trip, sizes = "(min-width: 1280px) 25rem, (min-width: 640px) 50vw, 100vw", credit, className = "" }: Props) {
  const photo = trip.cover_photo ? chosenPhoto(trip.cover_photo) : tripPhoto(trip);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <Drawing id={trip.id} />
      {trip.cover_file ? <OwnPicture key={trip.cover_file} id={trip.cover_file} small={sizes !== "100vw"} /> : photo && (
        <PlacePhoto key={photo.page} photo={photo} sizes={sizes} className="absolute inset-0 size-full">
          {credit && (
            <p className="absolute bottom-0 left-0 max-w-[62%] rounded-tr-lg bg-black/65 px-3 py-1.5 text-xs text-white sm:max-w-[70%] sm:text-sm">
              <span className="font-semibold">{photo.place}</span> <a href={photo.page} target="_blank" rel="noopener noreferrer" className="break-words underline">Photo: {photo.by}, {photo.licence}</a>
            </p>
          )}
        </PlacePhoto>
      )}
    </div>
  );
}

/** A picture someone uploaded. If it can't load, the drawing stays. */
function OwnPicture({ id, small }: { id: string; small: boolean }) {
  const { ref, url } = useFile<HTMLDivElement>(id, small);
  // eslint-disable-next-line @next/next/no-img-element -- it only exists on this device
  return <div ref={ref} className="absolute inset-0">{url && <img src={url} alt="Trip cover" className="size-full object-cover" />}</div>;
}
