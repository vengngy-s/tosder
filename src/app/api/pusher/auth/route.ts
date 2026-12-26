import { getDb } from "@/db";
import { parseChannel } from "@/lib/channels";
import { AppError, handler } from "@/server/errors";
import { getPusher } from "@/server/realtime";
import { requireApiUser } from "@/server/session";
import { requireTripAccess } from "@/server/trip-access";

/** Decides who may listen to a private channel. */
export const POST = handler(async (request: Request) => {
  const user = await requireApiUser();
  const body = new URLSearchParams(await request.text());
  const socketId = body.get("socket_id") ?? "";
  const name = body.get("channel_name") ?? "";
  const channel = parseChannel(name);
  if (!channel || !/^\d+\.\d+$/.test(socketId)) throw new AppError("invalid", "Unknown channel.");

  if (channel.type === "user") {
    if (channel.id !== user.id) throw new AppError("forbidden", "This channel belongs to someone else.");
  } else {
    await requireTripAccess(getDb(), channel.id, user.id, "view");
  }
  return Response.json(getPusher().authorizeChannel(socketId, name));
});
