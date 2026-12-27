/**
 * Addresses of the Neon backend. These are public by design: what each person
 * can read or change is decided inside the database (db/migrations/0002_rules.sql).
 * Local development and tests use the separate "test" copy.
 */
const region = "c-7.ap-southeast-1.aws.neon.tech";
const backend = (branch: string, endpoint: string) => ({
  relay: `https://${branch}-auth.compute.${region}`,
  files: `https://${branch}-files.compute.${region}`,
  auth: `https://${endpoint}.neonauth.${region}/neondb/auth`,
  data: `https://${endpoint}.apirest.${region}/neondb/rest/v1`,
});

export const config = process.env.NEXT_PUBLIC_BACKEND === "live"
  ? backend("br-bold-boat-bs0e0n11", "ep-long-fog-bs94ug9z")
  : backend("br-snowy-moon-bsy9puk5", "ep-steep-firefly-bs4fliko");
