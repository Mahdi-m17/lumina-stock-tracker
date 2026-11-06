import { NextRequest } from "next/server";
import { fetchYahooHistory } from "@/lib/market";
import { cacheJson, jsonError, readSymbolParam, tooMany } from "@/lib/api";
import { parseHistoryInterval, parseHistoryRange } from "@/lib/security";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "history", 40);
  if (limited) return limited;

  const parsed = readSymbolParam(request);
  if ("error" in parsed) return parsed.error;

  const range = parseHistoryRange(request.nextUrl.searchParams.get("range"));
  const interval = parseHistoryInterval(request.nextUrl.searchParams.get("interval"));
  const candles = await fetchYahooHistory(parsed.symbol, range, interval);
  if (!candles.length) return jsonError(`No history for ${parsed.symbol}`, 404);

  return cacheJson({ symbol: parsed.symbol, range, interval, candles }, 30);
}
