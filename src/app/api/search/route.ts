import { NextRequest, NextResponse } from "next/server";
import { searchSymbols } from "@/lib/market";
import { searchCatalog } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length < 1) {
    const popular = searchCatalog("", 12).map((i) => ({
      symbol: i.symbol,
      name: i.name,
      exchange: i.category,
      type: "CATALOG",
    }));
    return NextResponse.json({ results: popular });
  }

  const local = searchCatalog(q, 12).map((i) => ({
    symbol: i.symbol,
    name: i.name,
    exchange: i.category,
    type: "CATALOG",
  }));

  const remote = await searchSymbols(q);
  const seen = new Set(local.map((r) => r.symbol.toUpperCase()));
  const merged = [
    ...local,
    ...remote.filter((r: { symbol: string }) => {
      const sym = r.symbol.toUpperCase();
      if (seen.has(sym)) return false;
      seen.add(sym);
      return true;
    }),
  ].slice(0, 16);

  return NextResponse.json({ results: merged });
}
