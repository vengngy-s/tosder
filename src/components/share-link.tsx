"use client";
import { Copy, Share2 } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { joinAddress } from "@/lib/people";

const never = () => () => {};

/** A link to pass on with any chat app. `label` says whose link it is. */
export function ShareLink({ token, label, title }: { token: string; label: string; title: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(never, () => "share" in navigator, () => false);
  const address = joinAddress(token);
  async function copy() {
    field.current?.select();
    try { await navigator.clipboard.writeText(address); setCopied(true); }
    catch { setCopied(document.execCommand("copy")); }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <input ref={field} readOnly aria-label={label} value={address} onFocus={(event) => event.target.select()} className="h-11 min-w-0 flex-1 basis-48 rounded-lg border border-field bg-paper px-3 text-base" />
      <button type="button" onClick={() => void copy()} className="btn btn-quiet gap-2 border border-line"><Copy size={18} aria-hidden /><span aria-live="polite">{copied ? "Copied" : "Copy link"}</span></button>
      {canShare && <button type="button" onClick={() => void navigator.share({ title: "Tosder", text: `Join my trip "${title}" on Tosder`, url: address }).catch(() => {})} className="btn btn-quiet gap-2 border border-line"><Share2 size={18} aria-hidden />Share</button>}
    </div>
  );
}
