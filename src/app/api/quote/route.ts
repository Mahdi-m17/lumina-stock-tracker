import { NextRequest } from "next/server";
import { aggregateQuote } from "@/lib/market";
import { cacheJson, jsonError, readSymbolParam, tooMany } from "@/lib/api";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "quote", 60);
  if (limited) return limited;

  const parsed = readSymbolParam(request);
  if ("error" in parsed) return parsed.error;

  const quote = await aggregateQuote(parsed.symbol);
  if (!quote) return jsonError(`No data found for ${parsed.symbol}`, 404);

  return cacheJson(quote, 15);
}
