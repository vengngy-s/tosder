import "server-only";
import { z } from "zod";

const text = z.string().trim().min(1);

/** Each service is checked separately, so a missing key names the service that needs it. */
const schemas = {
  database: z.object({ DATABASE_URL: text }),
  clerk: z.object({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: text, CLERK_SECRET_KEY: text }),
  cloudinary: z.object({
    CLOUDINARY_CLOUD_NAME: text, CLOUDINARY_API_KEY: text, CLOUDINARY_API_SECRET: text,
  }),
  pusher: z.object({
    PUSHER_APP_ID: text, PUSHER_SECRET: text,
    NEXT_PUBLIC_PUSHER_KEY: text, NEXT_PUBLIC_PUSHER_CLUSTER: text,
  }),
};

export type Service = keyof typeof schemas;
export const services = Object.keys(schemas) as Service[];

/** Names of the missing variables. Never returns values. */
export function missingVariables(service: Service): string[] {
  const result = schemas[service].safeParse(process.env);
  return result.success ? [] : result.error.issues.map((issue) => String(issue.path[0]));
}

export function isConfigured(service: Service) {
  return missingVariables(service).length === 0;
}

export function env<S extends Service>(service: S): z.infer<(typeof schemas)[S]> {
  const result = schemas[service].safeParse(process.env);
  if (!result.success) {
    throw new Error(`${service} is not configured. Missing: ${missingVariables(service).join(", ")}`);
  }
  return result.data as z.infer<(typeof schemas)[S]>;
}
