import { config } from "./config";
import { UserError } from "./errors";
import { databaseToken, fileCache } from "./session";

export type ChatFile = { id: string; kind: "photo" | "voice"; width: number | null; height: number | null; seconds: number | null };
/** A photo or voice message on this device, ready to send. `small` is the preview of a photo. */
export type Draft = { kind: "photo" | "voice"; full: Blob; small?: Blob; width?: number; height?: number; seconds?: number };

export const longestVoice = 120;
export const mostPhotos = 10;

async function ask<T>(path: string, body: object): Promise<T> {
  const response = await fetch(config.files + path, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", authorization: `Bearer ${await databaseToken()}` } });
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  if (data?.code === "TS400") throw new UserError(data.message);
  if (data?.code === "42501") throw new UserError("You are no longer in this trip.");
  throw new Error(`Files: ${response.status}`);
}

const nameOf = (id: string, small: boolean) => (small ? `${id}-small` : id);
/** Each device downloads a file once, which keeps Tosder inside Neon's free limit. Without a cache it still works. */
const cache = async () => { try { return await caches.open(fileCache); } catch (error) { console.warn("could not keep: open", String(error)); return null; } };
const place = (name: string) => new URL(`/files/${name}`, location.origin).href;
async function keep(name: string, blob: Blob) {
  // Plain bytes, because Safari doesn't keep a downloaded blob.
  try { await (await cache())?.put(place(name), new Response(await blob.arrayBuffer(), { headers: { "content-type": blob.type } })); const c = await cache(); console.warn("could not keep? put", name.slice(-14), blob.size, blob.type, (await c?.keys())?.length, Boolean(await c?.match(place(name)))); }
  catch (error) { console.warn("This device could not keep a file.", error); }
}

type Form = { url: string; fields: Record<string, string> };
/** Sends the bytes of one file. Safe to repeat after a failure. */
export async function uploadFile(trip: string, id: string, draft: Draft) {
  const { kind, full, small, width, height, seconds } = draft;
  const forms = await ask<{ full: Form; small?: Form }>("/upload", { trip, file: id, fields: { kind, type: full.type, size: full.size, small_size: small?.size, width, height, seconds } });
  const put = async ({ url, fields }: Form, blob: Blob) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append("file", blob);
    const response = await fetch(url, { method: "POST", body: form });
    if (!response.ok) throw new Error(`Upload: ${response.status}`);
  };
  await Promise.all([put(forms.full, full), forms.small && small && put(forms.small, small)]);
  await Promise.all([keep(nameOf(id, false), full), small && keep(nameOf(id, true), small)]);
}

// Files that come into view together share one request for their links.
type Wanted = { id: string; resolve: (link: string) => void; reject: (reason: unknown) => void };
const wanted: Record<"small" | "full", Wanted[]> = { small: [], full: [] };
function linkTo(id: string, small: boolean) {
  const size = small ? "small" : "full";
  if (!wanted[size].length) setTimeout(() => {
    const all = wanted[size].splice(0);
    for (let from = 0; from < all.length; from += 50) {
      const some = all.slice(from, from + 50);
      ask<Record<string, string>>("/open", { files: [...new Set(some.map((want) => want.id))], small }).then(
        (links) => some.forEach((want) => (links[want.id] ? want.resolve(links[want.id]) : want.reject(new UserError("This is no longer available.")))),
        (reason) => some.forEach((want) => want.reject(reason)));
    }
  }, 30);
  return new Promise<string>((resolve, reject) => { wanted[size].push({ id, resolve, reject }); });
}

const loading = new Map<string, Promise<Blob>>();
/** The bytes of a file, from this device if it was opened here before. */
export function loadFile(id: string, small: boolean) {
  const name = nameOf(id, small);
  const start = async () => {
    const kept = await (await cache())?.match(place(name)).catch((error) => { console.warn("could not keep: match", String(error)); return undefined; });
    console.warn("could not keep? look", name.slice(-14), Boolean(kept));
    if (kept) return kept.blob();
    const response = await fetch(await linkTo(id, small));
    if (!response.ok) throw new Error(`Download: ${response.status}`);
    const blob = await response.blob();
    await keep(name, blob);
    return blob;
  };
  if (!loading.has(name)) loading.set(name, start().finally(() => loading.delete(name)));
  return loading.get(name)!;
}

/** After deleting a message: takes its file off this device, and has Tosder clear away files nobody can open. */
export async function clearFile(id: string) {
  const store = await cache();
  await Promise.all([true, false].map((small) => store?.delete(place(nameOf(id, small)))));
  await ask("/clean", {});
}

/** Fits a picture inside a square, without making it bigger. */
export function fit(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function draw(picture: HTMLImageElement, side: number, quality: number) {
  const size = fit(picture.naturalWidth, picture.naturalHeight, side);
  const canvas = Object.assign(document.createElement("canvas"), size);
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff"; // Behind see-through pictures: JPEG has no transparency.
  pen.fillRect(0, 0, size.width, size.height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, 0, 0, size.width, size.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("The picture could not be drawn.");
  return { blob, ...size };
}

/** Makes a photo small enough to send. Drawing it again also removes hidden details, such as where it was taken. */
export async function readPhoto(file: Blob): Promise<Draft> {
  const url = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const { blob: full, width, height } = await draw(picture, 1600, 0.8);
    const { blob: small } = await draw(picture, 480, 0.7);
    return { kind: "photo", full, small, width, height };
  } catch {
    throw new UserError("Tosder can't read one of these pictures. Try a JPEG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
