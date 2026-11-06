import { CATALOG_UNIVERSE } from "./catalog-universe";

export type CatalogItem = {
  symbol: string;
  name: string;
  category: CatalogCategory;
  rank: number;
};

export type CatalogCategory =
  | "Mega Cap"
  | "Social"
  | "Tech"
  | "Semiconductors"
  | "Software"
  | "Consumer"
  | "Retail"
  | "Finance"
  | "Healthcare"
  | "Energy"
  | "Industrials"
  | "Auto & EV"
  | "Telecom & Media"
  | "ETFs"
  | "Indices"
  | "Crypto"
  | "Commodities"
  | "International";

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  "Mega Cap",
  "Social",
  "Tech",
  "Semiconductors",
  "Software",
  "Consumer",
  "Retail",
  "Finance",
  "Healthcare",
  "Energy",
  "Industrials",
  "Auto & EV",
  "Telecom & Media",
  "ETFs",
  "Indices",
  "Crypto",
  "Commodities",
  "International",
];

/** Significance-ranked universe: household names first, then market-cap, then satellites. */
export const MARKET_CATALOG: CatalogItem[] = CATALOG_UNIVERSE.map((item) => ({
  ...item,
  category: item.category as CatalogCategory,
}));

/** Hot tape shown in the sidebar / ticker. */
export const TAPE_SYMBOLS = [
  "AAPL",
  "MSFT",
  "GOOGL",
  "AMZN",
  "NVDA",
  "META",
  "TSLA",
  "AVGO",
  "JPM",
  "V",
  "LLY",
  "XOM",
  "WMT",
  "COST",
  "NFLX",
  "AMD",
  "PLTR",
  "HOOD",
  "GME",
  "RDDT",
  "SPY",
  "QQQ",
  "BTC-USD",
  "ETH-USD",
  "SOL-USD",
  "IBIT",
  "COIN",
  "BA",
];

export function getCatalogItem(symbol: string): CatalogItem | undefined {
  const key = symbol.trim().toUpperCase();
  return MARKET_CATALOG.find((item) => item.symbol.toUpperCase() === key);
}

export function searchCatalog(query: string, limit = 20): CatalogItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return MARKET_CATALOG.slice(0, limit);

  const scored = MARKET_CATALOG.map((item) => {
    const sym = item.symbol.toLowerCase();
    const name = item.name.toLowerCase();
    const cat = item.category.toLowerCase();
    let score = 0;
    if (sym === q) score = 100;
    else if (sym.startsWith(q)) score = 80;
    else if (sym.includes(q)) score = 60;
    else if (name.startsWith(q)) score = 50;
    else if (name.includes(q)) score = 35;
    else if (cat.includes(q)) score = 20;
    if (score > 0) {
      const significance = Math.max(0, 18 - Math.log2((item.rank || 999) + 1));
      score += significance;
    }
    return { item, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.rank - b.item.rank || a.item.symbol.localeCompare(b.item.symbol));

  return scored.slice(0, limit).map((x) => x.item);
}

export function getByCategory(category: CatalogCategory | "All"): CatalogItem[] {
  const list = category === "All" ? MARKET_CATALOG : MARKET_CATALOG.filter((i) => i.category === category);
  const seen = new Set<string>();
  return list.filter((item) => {
    const key = `${item.category}:${item.symbol}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function catalogStats() {
  const byCategory = CATALOG_CATEGORIES.map((c) => ({
    category: c,
    count: MARKET_CATALOG.filter((i) => i.category === c).length,
  }));
  return { total: MARKET_CATALOG.length, byCategory };
}
