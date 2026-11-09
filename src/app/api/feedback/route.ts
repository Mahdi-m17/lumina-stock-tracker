import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const limited = tooMany(request, "feedback-submit", 20);
  if (limited) return limited;

  let body: {
    rating?: number;
    category?: string;
    message?: string;
    pageUrl?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON payload.", 400);
  }

  const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
  if (!message) {
    return jsonError("Feedback message is required.", 400);
  }

  const rating = typeof body.rating === "number" && body.rating >= 1 && body.rating <= 5 ? body.rating : 5;
  const category = typeof body.category === "string" ? body.category.slice(0, 50) : "general";
  const pageUrl = typeof body.pageUrl === "string" ? body.pageUrl.slice(0, 200) : "/";

  const user = await sessionUser(request);
  const db = getDb();

  // Create feedback table if not exists
  db.prepare(`
    CREATE TABLE IF NOT EXISTS user_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_email TEXT,
      rating INTEGER,
      category TEXT,
      message TEXT,
      page_url TEXT,
      created_at TEXT
    )
  `).run();

  const id = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  db.prepare(`
    INSERT INTO user_feedback (id, user_id, user_email, rating, category, message, page_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    user?.id || null,
    user?.email || "anonymous",
    rating,
    category,
    message,
    pageUrl,
    new Date().toISOString(),
  );

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
