import { NextRequest } from "next/server";
import { fetchNews } from "@/lib/market";
import { cacheJson, readSymbolParam, tooMany } from "@/lib/api";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "news", 40);
  if (limited) return limited;

  const parsed = readSymbolParam(request);
  if ("error" in parsed) return parsed.error;

  const news = await fetchNews(parsed.symbol);
  return cacheJson({ symbol: parsed.symbol, news }, 60);
}
