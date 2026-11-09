import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const startTime = Date.now();
  let dbStatus = "ok";

  try {
    const db = getDb();
    db.prepare("SELECT 1").get();
  } catch (e) {
    dbStatus = `error: ${e instanceof Error ? e.message : "database unavailable"}`;
  }

  const healthy = dbStatus === "ok";

  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      db: dbStatus,
      latencyMs: Date.now() - startTime,
      version: "1.0.0",
    },
    {
      status: healthy ? 200 : 503,
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    },
  );
}
