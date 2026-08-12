import { NextRequest, NextResponse } from "next/server";
import { fetchYahooHistory } from "@/lib/market";
import { predictPrice } from "@/lib/predict";

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  const horizon = Number(request.nextUrl.searchParams.get("horizon") ?? "7");

  if (!symbol) {
    return NextResponse.json({ error: "symbol is required" }, { status: 400 });
  }

  const candles = await fetchYahooHistory(symbol, "6mo", "1d");
  const prediction = predictPrice(symbol, candles, Math.min(30, Math.max(1, horizon)));

  if (!prediction) {
    return NextResponse.json(
      { error: "Not enough history to forecast this symbol" },
      { status: 422 },
    );
  }

  return NextResponse.json(prediction);
}
