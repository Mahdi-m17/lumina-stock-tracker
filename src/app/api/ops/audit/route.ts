import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { canAccessFoundry } from "@/lib/site-owner";
import {
  acknowledgeSecurityAlert,
  getAuditLogs,
  getSecurityAlerts,
  logAccessFailure,
  logAdminActivity,
  pruneAuditLogs,
} from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "ops-audit-get", 60);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/audit",
      reason: "Unauthenticated audit log query attempt",
    });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/audit",
      reason: "Forbidden - requires staff or owner privilege",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("Foundry audit console is only for the owner and admins.", 403);
  }

  const searchParams = request.nextUrl.searchParams;
  const limit = Number(searchParams.get("limit") || 50);
  const offset = Number(searchParams.get("offset") || 0);
  const category = searchParams.get("category") || undefined;
  const level = searchParams.get("level") || undefined;
  const status = searchParams.get("status") || undefined;
  const search = searchParams.get("search") || undefined;
  const sortBy = searchParams.get("sortBy") || undefined;
  const sortOrder = searchParams.get("sortOrder") || undefined;

  const { logs, total, retentionDays } = getAuditLogs({ limit, offset, category, level, status, search, sortBy, sortOrder });
  const { alerts, unacknowledgedCount } = getSecurityAlerts({ limit: 50 });

  return NextResponse.json(
    {
      logs,
      total,
      alerts,
      unacknowledgedCount,
      retentionDays,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "ops-audit-post", 30);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/audit [POST]",
      reason: "Unauthenticated alert action attempt",
    });
    return jsonError("Sign in first.", 401);
  }

  if (!canAccessFoundry(user)) {
    await logAccessFailure(request, {
      endpoint: "/api/ops/audit [POST]",
      reason: "Forbidden - requires staff or owner privilege",
      actor: user,
      requiredRole: "admin|owner",
    });
    return jsonError("Foundry audit console is only for the owner and admins.", 403);
  }

  let body: { action?: unknown; alertId?: unknown; retentionDays?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON payload.", 400);
  }

  const action = typeof body.action === "string" ? body.action : "";

  if (action === "acknowledge") {
    const alertId = typeof body.alertId === "string" ? body.alertId.trim() : "";
    if (!alertId) return jsonError("alertId is required.", 400);

    const ok = acknowledgeSecurityAlert(alertId);
    if (!ok) return jsonError("Alert not found.", 404);

    await logAdminActivity(request, {
      event: "admin.alert.acknowledged",
      actor: user,
      action: `Acknowledged security alert ${alertId}`,
      details: { alertId },
    });

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "prune") {
    if (user.role !== "owner") {
      await logAccessFailure(request, {
        endpoint: "/api/ops/audit [prune]",
        reason: "Forbidden - only owner can trigger manual audit log pruning",
        actor: user,
        requiredRole: "owner",
      });
      return jsonError("Only site owner can trigger manual log pruning.", 403);
    }

    const customDays = typeof body.retentionDays === "number" && body.retentionDays > 0 ? body.retentionDays : undefined;
    const result = pruneAuditLogs(customDays);

    await logAdminActivity(request, {
      event: "admin.logs.pruned",
      actor: user,
      action: "Manual audit log retention pruning executed",
      details: result,
    });

    return NextResponse.json({ ok: true, pruned: result }, { headers: { "Cache-Control": "no-store" } });
  }

  return jsonError("Invalid action. Supported: 'acknowledge', 'prune'.", 400);
}
