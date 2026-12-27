"use client";
import { useEffect, useRef, useState } from "react";
import { type Draft, longestVoice } from "@/lib/files";

type State = { status: "idle" | "asking" | "recording"; seconds: number; draft?: Draft; error?: string };
const idle: State = { status: "idle", seconds: 0 };
// The first one plays on every phone. Browsers that can't make it use one of the others.
const types = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export const canRecord = () => Boolean(typeof MediaRecorder !== "undefined" && navigator.mediaDevices?.getUserMedia);

/** Records one voice message. Nothing leaves the device until it is sent, and the microphone is off unless recording. */
export function useRecorder() {
  const [state, setState] = useState(idle);
  const session = useRef<{ stop: (keep: boolean) => void } | null>(null);
  useEffect(() => () => session.current?.stop(false), []);

  async function start() {
    let ended = false;
    let finish = (keep: boolean) => { ended = !keep || ended; };
    session.current = { stop: (keep) => finish(keep) };
    setState({ status: "asking", seconds: 0 });
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (reason) {
      const refused = reason instanceof DOMException && reason.name === "NotAllowedError";
      return setState({ ...idle, error: refused ? "Tosder can't use your microphone. Allow it for this site in your browser's settings." : "Tosder can't find a microphone that works." });
    }
    const off = () => stream.getTracks().forEach((track) => track.stop());
    if (ended) return off();
    const recorder = new MediaRecorder(stream, { mimeType: types.find((type) => MediaRecorder.isTypeSupported(type)), audioBitsPerSecond: 32_000 });
    const pieces: Blob[] = [];
    const began = performance.now();
    const length = () => Math.min(longestVoice, (performance.now() - began) / 1000);
    const timer = setInterval(() => { setState((old) => ({ ...old, seconds: length() })); if (length() >= longestVoice) finish(true); }, 250);
    let keeping = true;
    let seconds = 0;
    finish = (keep) => { if (ended) return; ended = true; keeping = keep; seconds = length(); clearInterval(timer); if (recorder.state !== "inactive") recorder.stop(); off(); };
    recorder.ondataavailable = ({ data }) => { if (data.size) pieces.push(data); };
    recorder.onstop = () => {
      finish(true); // A phone call can stop it too.
      if (!keeping) return;
      const full = new Blob(pieces, { type: recorder.mimeType.split(";")[0] });
      setState(full.size ? { ...idle, draft: { kind: "voice", full, seconds: Math.round(seconds * 10) / 10 } } : { ...idle, error: "Nothing was recorded. Try again." });
    };
    recorder.start();
    setState({ status: "recording", seconds: 0 });
  }
  const stop = () => session.current?.stop(true);
  const reset = () => { session.current?.stop(false); setState(idle); };
  return { ...state, start, stop, reset };
}
