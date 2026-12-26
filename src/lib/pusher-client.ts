"use client";
import Pusher from "pusher-js";

let client: Pusher | undefined;

/** One shared connection per tab, opened only when a screen needs live updates. */
export function getPusherClient() {
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
  if (!key || !cluster) return null;
  client ??= new Pusher(key, {
    cluster,
    channelAuthorization: { endpoint: "/api/pusher/auth", transport: "ajax" },
  });
  return client;
}
