import { NextRequest, NextResponse } from "next/server";
import { fetchNews } from "@/lib/market";

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  if (!symbol) {
    return NextResponse.json({ error: "symbol is required" }, { status: 400 });
  }

  const news = await fetchNews(symbol);
  return NextResponse.json({ symbol, news });
}
