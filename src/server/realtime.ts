import "server-only";
import Pusher from "pusher";
import { env } from "./env";

let client: Pusher | undefined;

export function getPusher() {
  if (!client) {
    const config = env("pusher");
    client = new Pusher({
      appId: config.PUSHER_APP_ID,
      key: config.NEXT_PUBLIC_PUSHER_KEY,
      secret: config.PUSHER_SECRET,
      cluster: config.NEXT_PUBLIC_PUSHER_CLUSTER,
      useTLS: true,
    });
  }
  return client;
}
