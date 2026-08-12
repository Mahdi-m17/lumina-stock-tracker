import { NextRequest, NextResponse } from "next/server";
import { aggregateQuote } from "@/lib/market";
import { TAPE_SYMBOLS } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("symbols");
  const symbols = (raw ? raw.split(",") : TAPE_SYMBOLS)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 36);

  // Fetch in small parallel batches to avoid hammering upstream feeds.
  const batchSize = 8;
  const quotes = [];
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const results = await Promise.all(batch.map((s) => aggregateQuote(s)));
    quotes.push(...results.filter(Boolean));
  }

  return NextResponse.json({ quotes });
}
