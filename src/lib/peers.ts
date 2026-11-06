import { MARKET_CATALOG, getCatalogItem } from "@/lib/catalog";

export type CompareMatchup = {
  left: string;
  right: string;
  label: string;
  why: string;
};

/** Direct rivals first — used as the default “vs” ticker instead of always Microsoft. */
const RIVALS: Record<string, string[]> = {
  AMD: ["INTC", "NVDA", "AVGO", "TSM"],
  INTC: ["AMD", "NVDA", "TSM", "AVGO"],
  NVDA: ["AMD", "AVGO", "TSM", "INTC"],
  AVGO: ["NVDA", "TSM", "QCOM", "AMD"],
  TSM: ["INTC", "ASML", "NVDA", "UMC"],
  QCOM: ["AVGO", "NVDA", "AAPL", "TXN"],
  ARM: ["QCOM", "NVDA", "INTC", "AMD"],
  MU: ["INTC", "AMD", "WDC", "TSM"],
  AMAT: ["LRCX", "KLAC", "ASML"],
  LRCX: ["AMAT", "KLAC", "ASML"],
  KLAC: ["AMAT", "LRCX", "ASML"],
  ASML: ["AMAT", "LRCX", "TSM"],
  SMCI: ["DELL", "HPQ", "NVDA"],
  DELL: ["HPQ", "SMCI", "IBM"],
  AAPL: ["MSFT", "GOOGL", "AMZN", "META"],
  MSFT: ["AAPL", "GOOGL", "ORCL", "AMZN"],
  GOOGL: ["MSFT", "META", "AMZN", "AAPL"],
  AMZN: ["WMT", "MSFT", "GOOGL", "BABA"],
  META: ["GOOGL", "SNAP", "RDDT", "AAPL"],
  NFLX: ["DIS", "WBD", "AMZN", "SPOT"],
  ORCL: ["MSFT", "CRM", "SAP", "NOW"],
  CRM: ["NOW", "MSFT", "ORCL", "ADBE"],
  ADBE: ["MSFT", "CRM", "INTU"],
  NOW: ["CRM", "MSFT", "ORCL"],
  INTU: ["ADP", "PAYX", "ADBE"],
  IBM: ["MSFT", "ORCL", "ACN", "PLTR"],
  PLTR: ["SNOW", "MSFT", "IBM", "DDOG"],
  SNOW: ["PLTR", "MDB", "DDOG", "MSFT"],
  CSCO: ["ANET", "AVGO", "IBM"],
  ANET: ["CSCO", "AVGO"],
  TSLA: ["F", "GM", "RIVN", "TM"],
  F: ["GM", "TSLA", "TM"],
  GM: ["F", "TSLA", "TM"],
  RIVN: ["LCID", "TSLA", "F"],
  LCID: ["RIVN", "TSLA"],
  NIO: ["XPEV", "LI", "TSLA"],
  V: ["MA", "AXP", "PYPL"],
  MA: ["V", "AXP", "PYPL"],
  PYPL: ["V", "MA", "HOOD"],
  AXP: ["V", "MA", "DFS"],
  KO: ["PEP", "MNST", "KDP"],
  PEP: ["KO", "MNST", "MDLZ"],
  MCD: ["SBUX", "YUM", "CMG"],
  SBUX: ["MCD", "CMG", "YUM"],
  WMT: ["COST", "TGT", "AMZN"],
  COST: ["WMT", "TGT", "BJ"],
  TGT: ["WMT", "COST", "AMZN"],
  HD: ["LOW", "TSCO"],
  LOW: ["HD", "TSCO"],
  NKE: ["LULU", "DECK", "UAA"],
  LULU: ["NKE", "DECK", "ONON"],
  JPM: ["BAC", "GS", "MS", "WFC"],
  BAC: ["JPM", "WFC", "C"],
  GS: ["MS", "JPM", "BLK"],
  MS: ["GS", "JPM", "SCHW"],
  WFC: ["JPM", "BAC", "C"],
  C: ["JPM", "BAC", "WFC"],
  BLK: ["BX", "KKR", "GS"],
  SCHW: ["MS", "HOOD", "JPM"],
  COIN: ["HOOD", "MSTR", "IBIT"],
  HOOD: ["COIN", "SCHW", "SOFI"],
  SOFI: ["HOOD", "PYPL", "AFRM"],
  MSTR: ["COIN", "IBIT", "NVDA"],
  IBIT: ["MSTR", "COIN", "FBTC"],
  XOM: ["CVX", "COP", "BP"],
  CVX: ["XOM", "COP", "SHEL"],
  COP: ["XOM", "CVX", "EOG"],
  LLY: ["NVO", "JNJ", "ABBV"],
  NVO: ["LLY", "AMGN", "PFE"],
  JNJ: ["PFE", "MRK", "ABBV", "UNH"],
  PFE: ["MRK", "JNJ", "BMY"],
  UNH: ["ELV", "CVS", "HUM"],
  ABBV: ["JNJ", "LLY", "MRK"],
  MRK: ["PFE", "JNJ", "ABBV"],
  BA: ["LMT", "RTX", "NOC"],
  LMT: ["RTX", "NOC", "BA"],
  CAT: ["DE", "CMI"],
  DE: ["CAT", "AGCO"],
  UPS: ["FDX"],
  FDX: ["UPS", "DAL"],
  DAL: ["UAL", "AAL", "LUV"],
  UAL: ["DAL", "AAL", "LUV"],
  DIS: ["NFLX", "PARA", "WBD"],
  T: ["VZ", "TMUS"],
  VZ: ["T", "TMUS"],
  TMUS: ["T", "VZ"],
  UBER: ["LYFT", "DASH", "ABNB"],
  LYFT: ["UBER", "DASH"],
  DASH: ["UBER", "ABNB"],
  ABNB: ["BKNG", "MAR", "UBER"],
  BKNG: ["ABNB", "EXPE", "MAR"],
  SNAP: ["META", "PINS", "RDDT"],
  PINS: ["SNAP", "META", "RDDT"],
  RDDT: ["SNAP", "META", "PINS"],
  SPOT: ["NFLX", "AAPL"],
  BABA: ["JD", "PDD", "AMZN"],
  SHOP: ["AMZN", "MELI"],
  GE: ["HON", "BA", "RTX"],
  HON: ["GE", "EMR"],
  PG: ["CL", "KMB", "UL"],
  SPY: ["QQQ", "DIA", "IWM", "VOO"],
  QQQ: ["SPY", "IWM", "DIA", "XLK"],
  IWM: ["SPY", "QQQ"],
  DIA: ["SPY", "QQQ"],
  "BTC-USD": ["ETH-USD", "SOL-USD", "IBIT"],
  "ETH-USD": ["BTC-USD", "SOL-USD", "LINK-USD"],
  "SOL-USD": ["ETH-USD", "AVAX-USD", "BTC-USD"],
  "BNB-USD": ["BTC-USD", "ETH-USD", "SOL-USD"],
  GLD: ["SLV", "IAU", "GDX"],
  SLV: ["GLD", "PPLT"],
};

const SHORT_NAME: Record<string, string> = {
  AMD: "AMD",
  INTC: "Intel",
  NVDA: "NVIDIA",
  AVGO: "Broadcom",
  TSM: "TSMC",
  QCOM: "Qualcomm",
  ASML: "ASML",
  AAPL: "Apple",
  MSFT: "Microsoft",
  GOOGL: "Alphabet",
  AMZN: "Amazon",
  META: "Meta",
  NFLX: "Netflix",
  ORCL: "Oracle",
  CRM: "Salesforce",
  NOW: "ServiceNow",
  ADBE: "Adobe",
  IBM: "IBM",
  PLTR: "Palantir",
  SNOW: "Snowflake",
  TSLA: "Tesla",
  F: "Ford",
  GM: "GM",
  RIVN: "Rivian",
  V: "Visa",
  MA: "Mastercard",
  PYPL: "PayPal",
  KO: "Coca-Cola",
  PEP: "Pepsi",
  MCD: "McDonald's",
  SBUX: "Starbucks",
  WMT: "Walmart",
  COST: "Costco",
  TGT: "Target",
  HD: "Home Depot",
  LOW: "Lowe's",
  NKE: "Nike",
  LULU: "Lululemon",
  JPM: "JPMorgan",
  BAC: "BofA",
  GS: "Goldman",
  MS: "Morgan Stanley",
  WFC: "Wells Fargo",
  COIN: "Coinbase",
  HOOD: "Robinhood",
  MSTR: "MicroStrategy",
  IBIT: "iShares Bitcoin",
  XOM: "Exxon",
  CVX: "Chevron",
  LLY: "Eli Lilly",
  NVO: "Novo Nordisk",
  JNJ: "J&J",
  UNH: "UnitedHealth",
  BA: "Boeing",
  LMT: "Lockheed",
  DIS: "Disney",
  T: "AT&T",
  VZ: "Verizon",
  TMUS: "T-Mobile",
  UBER: "Uber",
  LYFT: "Lyft",
  DASH: "DoorDash",
  ABNB: "Airbnb",
  SNAP: "Snap",
  RDDT: "Reddit",
  SPOT: "Spotify",
  BABA: "Alibaba",
  SPY: "S&P 500",
  QQQ: "Nasdaq",
  IWM: "Russell 2000",
  DIA: "Dow",
  "BTC-USD": "Bitcoin",
  "ETH-USD": "Ethereum",
  "SOL-USD": "Solana",
  "BNB-USD": "BNB",
  GLD: "Gold",
  SLV: "Silver",
};

const CLASSIC_PAIRS: Array<{ left: string; right: string; why: string }> = [
  { left: "AMD", right: "INTC", why: "x86 CPU rivals" },
  { left: "NVDA", right: "AMD", why: "GPU and AI silicon" },
  { left: "AAPL", right: "MSFT", why: "Mega-cap tech platforms" },
  { left: "GOOGL", right: "META", why: "Digital advertising" },
  { left: "AMZN", right: "WMT", why: "Retail and e-commerce" },
  { left: "KO", right: "PEP", why: "Beverage giants" },
  { left: "V", right: "MA", why: "Card networks" },
  { left: "F", right: "GM", why: "Detroit automakers" },
  { left: "TSLA", right: "F", why: "EV vs legacy auto" },
  { left: "WMT", right: "COST", why: "Big-box retail" },
  { left: "JPM", right: "GS", why: "Wall Street banks" },
  { left: "XOM", right: "CVX", why: "Integrated oil" },
  { left: "DIS", right: "NFLX", why: "Streaming and studios" },
  { left: "T", right: "VZ", why: "U.S. wireless" },
  { left: "COIN", right: "HOOD", why: "Retail trading apps" },
  { left: "BTC-USD", right: "ETH-USD", why: "Largest crypto assets" },
  { left: "SPY", right: "QQQ", why: "S&P 500 vs Nasdaq 100" },
  { left: "UBER", right: "LYFT", why: "Rideshare" },
  { left: "HD", right: "LOW", why: "Home improvement" },
  { left: "BA", right: "LMT", why: "Aerospace and defense" },
  { left: "CRM", right: "NOW", why: "Enterprise software" },
  { left: "NKE", right: "LULU", why: "Athletic apparel" },
  { left: "LLY", right: "NVO", why: "Obesity and diabetes drugs" },
  { left: "DAL", right: "UAL", why: "U.S. airlines" },
];

function norm(symbol: string) {
  return symbol.trim().toUpperCase();
}

export function displayName(symbol: string) {
  const key = norm(symbol);
  if (SHORT_NAME[key]) return SHORT_NAME[key];
  const item = getCatalogItem(key);
  if (!item) return key;
  return item.name.replace(/,?\s+(Inc\.|Corp\.|Corporation|Ltd\.|Limited|Co\.|Class [A-Z].*)$/i, "").trim() || key;
}

export function matchupLabel(left: string, right: string) {
  return `${displayName(left)} vs ${displayName(right)}`;
}

function toMatchup(left: string, right: string, why: string): CompareMatchup {
  return { left: norm(left), right: norm(right), label: matchupLabel(left, right), why };
}

function categoryPeers(symbol: string, limit: number): string[] {
  const item = getCatalogItem(symbol);
  if (!item) return [];
  return MARKET_CATALOG.filter((c) => c.category === item.category && norm(c.symbol) !== norm(item.symbol))
    .sort((a, b) => Math.abs(a.rank - item.rank) - Math.abs(b.rank - item.rank) || a.rank - b.rank)
    .slice(0, limit)
    .map((c) => c.symbol);
}

export function comparisonPeers(symbol: string, limit = 6): string[] {
  const key = norm(symbol);
  const mapped = (RIVALS[key] ?? []).map(norm).filter((s) => s !== key);
  const extras = categoryPeers(key, limit + 4);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ticker of [...mapped, ...extras]) {
    if (seen.has(ticker) || ticker === key) continue;
    seen.add(ticker);
    out.push(ticker);
    if (out.length >= limit) break;
  }
  return out;
}

export function defaultCompareSymbol(symbol: string): string {
  const key = norm(symbol);
  const peer = comparisonPeers(key, 1)[0];
  if (peer && peer !== key) return peer;
  if (key !== "SPY") return "SPY";
  return "QQQ";
}

function involves(pair: { left: string; right: string }, symbol: string) {
  const key = norm(symbol);
  return norm(pair.left) === key || norm(pair.right) === key;
}

export function matchupsFor(symbol: string): CompareMatchup[] {
  const key = norm(symbol);
  const named = CLASSIC_PAIRS.filter((pair) => involves(pair, key)).map((pair) =>
    toMatchup(pair.left, pair.right, pair.why),
  );
  if (named.length) return named;
  const peers = comparisonPeers(key, 3);
  return peers.map((peer) => toMatchup(key, peer, "Same sector or closest rival"));
}

export function classicMatchups(excludeSymbol?: string, limit = 8): CompareMatchup[] {
  const skip = excludeSymbol ? norm(excludeSymbol) : "";
  return CLASSIC_PAIRS.filter((pair) => !skip || !involves(pair, skip))
    .slice(0, limit)
    .map((pair) => toMatchup(pair.left, pair.right, pair.why));
}

export function relatedSymbols(symbol: string, limit = 10): string[] {
  const key = norm(symbol);
  const seen = new Set<string>([key]);
  const out: string[] = [];
  for (const ticker of [...comparisonPeers(key, 8), ...categoryPeers(key, 12)]) {
    if (seen.has(ticker)) continue;
    seen.add(ticker);
    out.push(ticker);
    if (out.length >= limit) break;
  }
  return out;
}
