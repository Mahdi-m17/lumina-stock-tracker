import { NextRequest } from "next/server";
import { fetchNews, fetchYahooHistory } from "@/lib/market";
import { predictPrice } from "@/lib/predict";
import { analyzeNewsSentiment } from "@/lib/sentiment";
import { cacheJson, jsonError, readSymbolParam, tooMany } from "@/lib/api";
import { parseHorizon } from "@/lib/security";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "predict", 20);
  if (limited) return limited;

  const parsed = readSymbolParam(request);
  if ("error" in parsed) return parsed.error;

  const horizon = parseHorizon(request.nextUrl.searchParams.get("horizon"));
  const [candles, news] = await Promise.all([
    fetchYahooHistory(parsed.symbol, "2y", "1d"),
    fetchNews(parsed.symbol).catch(() => []),
  ]);
  const sentiment = analyzeNewsSentiment(news);
  const prediction = predictPrice(parsed.symbol, candles, horizon, sentiment);

  if (!prediction) {
    return jsonError("Not enough history to forecast this symbol", 422);
  }

  return cacheJson(prediction, 30);
}
