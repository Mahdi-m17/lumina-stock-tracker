import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { executePaperOrder, loadPaperAccount, savePaperAccount } from "@/lib/user-store";
import type { PaperAccount, PaperOrder, PaperPosition } from "@/lib/types";
import {
  isValidCurrency,
  isValidOrderSide,
  isValidOrderStatus,
  isValidSymbol,
} from "@/lib/security";
import { logAccessFailure, logValidationFailure } from "@/lib/audit-logger";

function sanitizePosition(raw: unknown): PaperPosition | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<PaperPosition>;
  if (!p.symbol || typeof p.symbol !== "string" || !isValidSymbol(p.symbol)) return null;
  if (typeof p.shares !== "number" || !Number.isFinite(p.shares) || p.shares <= 0 || p.shares > 10_000_000) return null;
  if (typeof p.avgCost !== "number" || !Number.isFinite(p.avgCost) || p.avgCost < 0 || p.avgCost > 1_000_000) return null;
  return {
    symbol: p.symbol.toUpperCase(),
    shares: p.shares,
    avgCost: p.avgCost,
    updatedAt: typeof p.updatedAt === "string" ? p.updatedAt.slice(0, 40) : new Date().toISOString(),
  };
}

function sanitizeOrder(raw: unknown): PaperOrder | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Partial<PaperOrder>;
  if (!o.symbol || typeof o.symbol !== "string" || !isValidSymbol(o.symbol)) return null;
  if (!o.side || typeof o.side !== "string" || !isValidOrderSide(o.side)) return null;
  if (typeof o.shares !== "number" || !Number.isFinite(o.shares) || o.shares <= 0 || o.shares > 10_000_000) return null;
  if (typeof o.price !== "number" || !Number.isFinite(o.price) || o.price < 0 || o.price > 1_000_000) return null;
  if (typeof o.total !== "number" || !Number.isFinite(o.total) || o.total < 0 || o.total > 10_000_000_000) return null;
  if (!o.status || typeof o.status !== "string" || !isValidOrderStatus(o.status)) return null;
  return {
    id: typeof o.id === "string" ? o.id.slice(0, 64) : `ord_${Date.now()}`,
    symbol: o.symbol.toUpperCase(),
    side: o.side,
    shares: o.shares,
    price: o.price,
    total: o.total,
    status: o.status,
    note: typeof o.note === "string" ? o.note.slice(0, 200).replace(/[\u0000-\u001f\u007f]/g, "") : undefined,
    createdAt: typeof o.createdAt === "string" ? o.createdAt.slice(0, 40) : new Date().toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/paper", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  const account = await loadPaperAccount(user.id);
  return NextResponse.json({ account: account ?? null }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const limited = tooMany(request, "paper-put", 40);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/paper [PUT]", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  let body: { account?: PaperAccount };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid request payload.", 400);
  }

  if (!body.account || typeof body.account !== "object") {
    await logValidationFailure(request, { field: "account", reason: "Missing account object" });
    return jsonError("Missing account object.", 400);
  }

  const raw = body.account;
  if (typeof raw.cash !== "number" || !Number.isFinite(raw.cash) || raw.cash < 0 || raw.cash > 1_000_000_000) {
    await logValidationFailure(request, { field: "cash", reason: "Invalid cash amount", value: raw.cash });
    return jsonError("Invalid cash amount.", 400);
  }

  const currency = typeof raw.currency === "string" && isValidCurrency(raw.currency) ? raw.currency.toUpperCase() : "USD";
  const brokerProvider = raw.broker?.provider === "demo-broker" ? "demo-broker" : "meridian-paper";
  const brokerLabel = typeof raw.broker?.accountLabel === "string" ? raw.broker.accountLabel.slice(0, 60) : "Lumina Paper Desk";

  const sanitizedPositions: PaperPosition[] = [];
  if (Array.isArray(raw.positions)) {
    for (const p of raw.positions.slice(0, 100)) {
      const valid = sanitizePosition(p);
      if (valid) sanitizedPositions.push(valid);
    }
  }

  const sanitizedOrders: PaperOrder[] = [];
  if (Array.isArray(raw.orders)) {
    for (const o of raw.orders.slice(0, 100)) {
      const valid = sanitizeOrder(o);
      if (valid) sanitizedOrders.push(valid);
    }
  }

  const safeAccount: PaperAccount = {
    cash: raw.cash,
    currency,
    broker: {
      provider: brokerProvider,
      connected: Boolean(raw.broker?.connected),
      accountLabel: brokerLabel,
    },
    positions: sanitizedPositions,
    orders: sanitizedOrders,
  };

  await savePaperAccount(user.id, safeAccount);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "paper-order", 60);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    await logAccessFailure(request, { endpoint: "/api/paper [POST]", reason: "Unauthenticated" });
    return jsonError("Sign in first.", 401);
  }

  let body: {
    order?: unknown;
    positions?: unknown[];
    newCash?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    await logValidationFailure(request, { field: "body", reason: "Malformed JSON payload" });
    return jsonError("Invalid request payload.", 400);
  }

  const safeOrder = sanitizeOrder(body.order);
  if (!safeOrder) {
    await logValidationFailure(request, { field: "order", reason: "Invalid paper order specifications" });
    return jsonError("Invalid paper order specifications.", 400);
  }

  if (typeof body.newCash !== "number" || !Number.isFinite(body.newCash) || body.newCash < 0 || body.newCash > 1_000_000_000) {
    await logValidationFailure(request, { field: "newCash", reason: "Invalid cash balance calculation", value: body.newCash });
    return jsonError("Invalid cash balance calculation.", 400);
  }

  if (!Array.isArray(body.positions)) {
    await logValidationFailure(request, { field: "positions", reason: "Invalid positions collection" });
    return jsonError("Invalid positions collection.", 400);
  }

  const safePositions: PaperPosition[] = [];
  for (const pos of body.positions.slice(0, 100)) {
    const valid = sanitizePosition(pos);
    if (valid) safePositions.push(valid);
  }

  await executePaperOrder(user.id, safeOrder, safePositions, body.newCash);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
