import { fetchWithToken, NeonPostgrestClient } from "@neon/postgrest-js";
import { config } from "./config";
import { databaseToken } from "./session";

/** Database requests from the browser. Every one is checked by the database's own rules. */
export const db = new NeonPostgrestClient({
  dataApiUrl: config.data,
  options: { global: { fetch: fetchWithToken(databaseToken) } },
});

export type Profile = { user_id: string; display_name: string; bio: string | null; avatar_url: string | null };
