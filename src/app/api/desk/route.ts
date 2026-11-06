import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { loadDesk, saveDesk, emptyDeskPrefs, toPublic } from "@/lib/user-store";
import type { AppNotification, PriceAlert, TrackingPrefs } from "@/lib/types";
import { logAccessFailure, logValidationFailure } from "@/lib/audit-logger";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/desk", reason: "Unauthenticated desk read attempt" });
    return jsonError("Sign in first.", 401);
  }
  const desk = await loadDesk(user.id);
  return NextResponse.json(
    { desk: desk ?? null, user: toPublic(user) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(request: NextRequest) {
  const limited = tooMany(request, "desk-put", 40);
  if (limited) return limited;
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/desk [PUT]", reason: "Unauthenticated desk update attempt" });
    return jsonError("Sign in first.", 401);
  }

  let body: {
    favorites?: unknown;
    tracked?: unknown;
    alerts?: unknown;
    prefs?: unknown;
    notifications?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload in desk update" });
    return jsonError("Invalid request.", 400);
  }

  const asSymbols = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string").slice(0, 40)
      : [];
  const alerts = Array.isArray(body.alerts) ? (body.alerts as PriceAlert[]).slice(0, 40) : [];
  const notifications = Array.isArray(body.notifications)
    ? (body.notifications as AppNotification[]).slice(0, 80)
    : [];
  const prefs = {
    ...emptyDeskPrefs(),
    ...(typeof body.prefs === "object" && body.prefs ? (body.prefs as Partial<TrackingPrefs>) : {}),
  };

  await saveDesk(user.id, {
    favorites: asSymbols(body.favorites),
    tracked: asSymbols(body.tracked),
    alerts,
    prefs,
    notifications,
  });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
