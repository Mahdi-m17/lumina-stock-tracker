import { NextRequest } from "next/server";
import { searchSymbols } from "@/lib/market";
import { searchCatalog } from "@/lib/catalog";
import { isValidSymbol, sanitizeSearchQuery } from "@/lib/security";
import { cacheJson, tooMany } from "@/lib/api";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "search", 40);
  if (limited) return limited;

  const q = sanitizeSearchQuery(request.nextUrl.searchParams.get("q"));
  if (!q) {
    const popular = searchCatalog("", 12).map((item) => ({
      symbol: item.symbol,
      name: item.name,
      exchange: item.category,
      type: "CATALOG",
    }));
    return cacheJson({ results: popular }, 60);
  }

  const local = searchCatalog(q, 12).map((item) => ({
    symbol: item.symbol,
    name: item.name,
    exchange: item.category,
    type: "CATALOG",
  }));

  const remote = await searchSymbols(q);
  const seen = new Set(local.map((r) => r.symbol.toUpperCase()));
  const merged = [
    ...local,
    ...remote.filter((r: { symbol: string }) => {
      const symbol = r.symbol.toUpperCase();
      if (!isValidSymbol(symbol) || seen.has(symbol)) return false;
      seen.add(symbol);
      return true;
    }),
  ].slice(0, 16);

  return cacheJson({ results: merged }, 30);
}
