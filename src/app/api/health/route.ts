import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { isConfigured, services } from "@/server/env";

export const dynamic = "force-dynamic";

/** Shows what works, never keys or error details. */
export async function GET() {
  const configured = Object.fromEntries(services.map((service) => [service, isConfigured(service)]));
  let tables = false;
  try {
    await getDb().execute(sql`select 1 from expense_categories limit 1`);
    tables = true;
  } catch { /* reported as tables: false */ }
  const ready = tables && configured.clerk;
  return Response.json({ status: ready ? "ok" : "incomplete", configured, tables }, { status: ready ? 200 : 503 });
}
