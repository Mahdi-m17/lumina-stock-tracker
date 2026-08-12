import { NextRequest, NextResponse } from "next/server";
import { aggregateQuote } from "@/lib/market";

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  if (!symbol) {
    return NextResponse.json({ error: "symbol is required" }, { status: 400 });
  }

  const quote = await aggregateQuote(symbol);
  if (!quote) {
    return NextResponse.json({ error: `No data found for ${symbol}` }, { status: 404 });
  }

  return NextResponse.json(quote);
}
