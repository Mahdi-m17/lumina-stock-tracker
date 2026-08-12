import { NextRequest, NextResponse } from "next/server";
import { fetchYahooHistory } from "@/lib/market";

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  const range = request.nextUrl.searchParams.get("range") ?? "3mo";
  const interval = request.nextUrl.searchParams.get("interval") ?? "1d";

  if (!symbol) {
    return NextResponse.json({ error: "symbol is required" }, { status: 400 });
  }

  const candles = await fetchYahooHistory(symbol, range, interval);
  if (!candles.length) {
    return NextResponse.json({ error: `No history for ${symbol}` }, { status: 404 });
  }

  return NextResponse.json({ symbol, range, interval, candles });
}
