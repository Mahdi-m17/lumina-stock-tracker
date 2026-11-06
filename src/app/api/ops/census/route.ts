import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { canAccessFoundry } from "@/lib/site-owner";
import { listOwnerCensus, getDatabaseStats, backupDatabase } from "@/lib/user-store";
import { logAccessFailure, logAdminActivity } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/census", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/census",
      reason: "Forbidden - staff role required",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("Foundry is only for the owner and admins.", 403);
  }

  const users = await listOwnerCensus();
  const database = getDatabaseStats();

  return NextResponse.json(
    { users, count: users.length, database, source: "sqlite-wal" },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/ops/census [POST]", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  if (user.role !== "owner") {
    await logAccessFailure(request, {
      endpoint: "/api/ops/census [POST]",
      reason: "Forbidden - only owner can trigger database backups",
      actor: user,
      requiredRole: "owner",
    });
    return jsonError("Only the site owner can trigger manual backups.", 403);
  }

  const backup = backupDatabase();

  await logAdminActivity(request, {
    event: "admin.backup.triggered",
    actor: user,
    action: "Manual database backup created",
    details: { filename: backup.filename, size: backup.size, encrypted: backup.encrypted },
  });

  return NextResponse.json(
    {
      ok: true,
      backup: {
        filename: backup.filename,
        size: backup.size,
        encrypted: backup.encrypted,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
