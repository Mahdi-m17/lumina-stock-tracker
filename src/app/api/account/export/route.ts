import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { exportUserData } from "@/lib/user-store";
import { logAccessFailure, recordAuditLog } from "@/lib/audit-logger";

/**
 * GDPR (Art. 15 & 20) & CCPA Right to Access & Data Portability Endpoint
 * Exports all user personal data in machine-readable JSON format.
 */
export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, {
      endpoint: "/api/account/export",
      reason: "Unauthenticated data export request",
    });
    return jsonError("Sign in to export your account data.", 401);
  }

  const exportData = await exportUserData(user.id);
  if (!exportData) {
    return jsonError("User data could not be retrieved.", 404);
  }

  void recordAuditLog({
    level: "info",
    category: "privacy",
    event: "privacy.data.export",
    actorEmail: user.email,
    actorId: user.id,
    ip: request.headers.get("x-forwarded-for") || "127.0.0.1",
    userAgent: request.headers.get("user-agent") || undefined,
    endpoint: "/api/account/export",
    status: "success",
    details: {
      username: user.username,
      gdprArticle: "15_20",
    },
  });

  const filename = `lumina-data-export-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    },
  });
}
