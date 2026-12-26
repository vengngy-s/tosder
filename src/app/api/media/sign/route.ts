import { getDb } from "@/db";
import { env } from "@/server/env";
import { AppError, handler } from "@/server/errors";
import { signUpload, uploadRequest } from "@/server/media";
import { requireApiUser } from "@/server/session";
import { requireTripAccess } from "@/server/trip-access";

export const POST = handler(async (request: Request) => {
  const user = await requireApiUser();
  const input = uploadRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) throw new AppError("invalid", input.error.issues[0].message);
  await requireTripAccess(getDb(), input.data.tripId, user.id, "edit");
  return Response.json(signUpload(input.data, env("cloudinary")));
});
