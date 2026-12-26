import { v2 as cloudinary } from "cloudinary";
import { z } from "zod";

const MB = 1024 * 1024;

export const uploadRules = {
  photo: { formats: ["jpg", "jpeg", "png", "webp", "heic"], maxBytes: 10 * MB },
  document: { formats: ["pdf", "jpg", "jpeg", "png"], maxBytes: 10 * MB },
} as const;

export const uploadRequest = z.object({
  tripId: z.uuid(),
  kind: z.enum(["photo", "document"]),
  format: z.string().toLowerCase(),
  bytes: z.number().int().positive(),
}).superRefine((value, context) => {
  const rule = uploadRules[value.kind];
  if (!(rule.formats as readonly string[]).includes(value.format)) {
    context.addIssue({ code: "custom", path: ["format"], message: `Use one of: ${rule.formats.join(", ")}.` });
  }
  if (value.bytes > rule.maxBytes) {
    context.addIssue({ code: "custom", path: ["bytes"], message: `Files can be up to ${rule.maxBytes / MB} MB.` });
  }
});

/**
 * Signs one direct browser-to-Cloudinary upload. All trip media is uploaded as
 * "authenticated", so a file opens only through a signed link from this server.
 */
export function signUpload(
  input: Pick<z.infer<typeof uploadRequest>, "tripId" | "kind">,
  config: { CLOUDINARY_CLOUD_NAME: string; CLOUDINARY_API_KEY: string; CLOUDINARY_API_SECRET: string },
  now = Date.now(),
) {
  const params = {
    allowed_formats: uploadRules[input.kind].formats.join(","),
    folder: `tosder/trips/${input.tripId}/${input.kind}s`,
    timestamp: Math.floor(now / 1000),
    type: "authenticated",
  };
  return {
    url: `https://api.cloudinary.com/v1_1/${config.CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: {
      ...params,
      api_key: config.CLOUDINARY_API_KEY,
      signature: cloudinary.utils.api_sign_request(params, config.CLOUDINARY_API_SECRET),
    },
  };
}
