import { NextRequest } from "next/server";
import { aggregateQuote } from "@/lib/market";
import { TAPE_SYMBOLS } from "@/lib/catalog";
import { parseSymbolList } from "@/lib/security";
import { cacheJson, tooMany } from "@/lib/api";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "watchlist", 30);
  if (limited) return limited;

  const raw = request.nextUrl.searchParams.get("symbols");
  const symbols = raw ? parseSymbolList(raw, 24) : TAPE_SYMBOLS.slice(0, 24);

  const batchSize = 8;
  const quotes = [];
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const results = await Promise.all(batch.map((s) => aggregateQuote(s)));
    quotes.push(...results.filter(Boolean));
  }

  return cacheJson({ quotes }, 15);
}
