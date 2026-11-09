import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { emptyDeskPrefs, loadDesk, saveDesk } from "@/lib/user-store";
import { isValidSymbol } from "@/lib/security";
import type { AlertChannel, AlertType, PriceAlert } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in to access alerts.", 401);

  const desk = await loadDesk(user.id);
  const alerts = desk?.alerts ?? [];

  return NextResponse.json({
    alerts,
    activeCount: alerts.filter((a) => !a.triggeredAt && !a.paused).length,
    pausedCount: alerts.filter((a) => a.paused).length,
    triggeredCount: alerts.filter((a) => Boolean(a.triggeredAt)).length,
  });
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "alert-create", 30);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  let body: {
    symbol?: string;
    type?: AlertType;
    target?: number;
    direction?: "above" | "below";
    channels?: AlertChannel[];
    keyword?: string;
    sentimentTarget?: "bullish" | "bearish";
    portfolioMetric?: "drawdown" | "cash_below" | "equity_above";
    eventKind?: "earnings" | "dividend";
    label?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON payload.", 400);
  }

  const symbol = (body.symbol || "SPY").toUpperCase();
  if (body.type !== "portfolio" && !isValidSymbol(symbol)) {
    return jsonError("Invalid stock symbol.", 400);
  }

  const target = typeof body.target === "number" && Number.isFinite(body.target) ? body.target : 0;
  const direction = body.direction === "below" ? "below" : "above";
  const type: AlertType = body.type || "price";
  const channels: AlertChannel[] = Array.isArray(body.channels) && body.channels.length
    ? body.channels
    : ["browser", "inapp"];

  const newAlert: PriceAlert = {
    id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    symbol,
    type,
    target,
    direction,
    channels,
    createdAt: new Date().toISOString(),
    paused: false,
    keyword: body.keyword?.slice(0, 100),
    sentimentTarget: body.sentimentTarget,
    portfolioMetric: body.portfolioMetric,
    eventKind: body.eventKind,
    label: body.label?.slice(0, 100),
  };

  const desk = await loadDesk(user.id);
  const existing = desk?.alerts || [];
  const updated = [newAlert, ...existing].slice(0, 50);

  await saveDesk(user.id, {
    favorites: desk?.favorites || [],
    tracked: desk?.tracked || [],
    alerts: updated,
    prefs: desk?.prefs || emptyDeskPrefs(),
    notifications: desk?.notifications || [],
  });

  return NextResponse.json({ ok: true, alert: newAlert }, { status: 201 });
}

export async function PUT(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  let body: { id?: string; paused?: boolean };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON payload.", 400);
  }

  if (!body.id) return jsonError("Alert ID is required.", 400);

  const desk = await loadDesk(user.id);
  const existing = desk?.alerts || [];
  const updated = existing.map((a) => (a.id === body.id ? { ...a, paused: Boolean(body.paused) } : a));

  await saveDesk(user.id, {
    favorites: desk?.favorites || [],
    tracked: desk?.tracked || [],
    alerts: updated,
    prefs: desk?.prefs || emptyDeskPrefs(),
    notifications: desk?.notifications || [],
  });

  return NextResponse.json({ ok: true, alerts: updated });
}

export async function DELETE(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) return jsonError("Sign in first.", 401);

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return jsonError("Alert ID is required.", 400);

  const desk = await loadDesk(user.id);
  const existing = desk?.alerts || [];
  const updated = existing.filter((a) => a.id !== id);

  await saveDesk(user.id, {
    favorites: desk?.favorites || [],
    tracked: desk?.tracked || [],
    alerts: updated,
    prefs: desk?.prefs || emptyDeskPrefs(),
    notifications: desk?.notifications || [],
  });

  return NextResponse.json({ ok: true, alerts: updated });
}
