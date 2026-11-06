import type { Candle, NewsItem, Quote, SourceQuote, SourceStatus } from "@/lib/types";
import {
  isValidSymbol,
  parseHistoryInterval,
  parseHistoryRange,
  safeHttpUrl,
} from "@/lib/security";
import { getOrFetchWithCache } from "@/lib/market-cache";

const YAHOO_CHART = "https://query1.finance.yahoo.com/v8/finance/chart";
const YAHOO_CHART_MIRROR = "https://query2.finance.yahoo.com/v8/finance/chart";
const YAHOO_QUOTE = "https://query1.finance.yahoo.com/v7/finance/quote";
const YAHOO_SEARCH = "https://query2.finance.yahoo.com/v1/finance/search";
const YAHOO_NEWS = "https://query1.finance.yahoo.com/v1/finance/search";
const STOOQ = "https://stooq.com/q/l/";
const FINNHUB = "https://finnhub.io/api/v1";
const COINGECKO = "https://api.coingecko.com/api/v3";
const BINANCE = "https://api.binance.com/api/v3";
const ALPHA_VANTAGE = "https://www.alphavantage.co/query";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
};

type OutboundInit = RequestInit & { next?: { revalidate?: number } };

function outbound(url: string, init: OutboundInit = {}) {
  return fetch(url, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  });
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function isCryptoSymbol(symbol: string): boolean {
  return /-(USD|USDT|EUR|BTC)$/i.test(symbol) || ["BTC", "ETH", "SOL", "XRP", "ADA", "DOGE"].includes(symbol.toUpperCase());
}

function cryptoIdFromSymbol(symbol: string): string | null {
  const base = symbol.toUpperCase().replace(/-USD$|-USDT$|-EUR$|-BTC$/, "");
  const map: Record<string, string> = {
    BTC: "bitcoin",
    ETH: "ethereum",
    SOL: "solana",
    XRP: "ripple",
    ADA: "cardano",
    DOGE: "dogecoin",
    AVAX: "avalanche-2",
    DOT: "polkadot",
    LINK: "chainlink",
    MATIC: "matic-network",
    POL: "matic-network",
    BNB: "binancecoin",
    LTC: "litecoin",
    UNI: "uniswap",
    ATOM: "cosmos",
    NEAR: "near",
    APT: "aptos",
    ARB: "arbitrum",
    OP: "optimism",
    SUI: "sui",
    SEI: "sei-network",
    TON: "the-open-network",
    TRX: "tron",
    SHIB: "shiba-inu",
    PEPE: "pepe",
    WIF: "dogwifcoin",
    BONK: "bonk",
    AAVE: "aave",
    MKR: "maker",
    CRV: "curve-dao-token",
    LDO: "lido-dao",
    ENA: "ethena",
    FET: "fetch-ai",
    RENDER: "render-token",
    INJ: "injective-protocol",
    TIA: "celestia",
    FIL: "filecoin",
    ICP: "internet-computer",
    HBAR: "hedera-hashgraph",
    ALGO: "algorand",
    XLM: "stellar",
    ETC: "ethereum-classic",
    BCH: "bitcoin-cash",
    STX: "blockstack",
    IMX: "immutable-x",
    GRT: "the-graph",
    SAND: "the-sandbox",
    MANA: "decentraland",
    AXS: "axie-infinity",
    FLOW: "flow",
    EGLD: "elrond-erd-2",
    KAS: "kaspa",
    TAO: "bittensor",
    WLD: "worldcoin-wld",
    JUP: "jupiter-exchange-solana",
    PYTH: "pyth-network",
    ONDO: "ondo-finance",
    PENDLE: "pendle",
    RUNE: "thorchain",
    USDT: "tether",
    USDC: "usd-coin",
    DAI: "dai",
    HYPE: "hyperliquid",
    BERA: "berachain-bera",
    MOVE: "movement",
    EIGEN: "eigenlayer",
    ETHFI: "ether-fi",
    MORPHO: "morpho",
    RAY: "raydium",
    ORCA: "orca",
    JASMY: "jasmycoin",
    RNDR: "render-token",
    AKT: "akash-network",
    AR: "arweave",
    XMR: "monero",
    LUNC: "terra-luna",
    FLOKI: "floki",
    MEME: "memecoin-2",
    POPCAT: "popcat",
    NOT: "notcoin",
    MANTA: "manta-network",
    METIS: "metis-token",
    LPT: "livepeer",
    MINA: "mina-protocol",
    CFX: "conflux-token",
    VIRTUAL: "virtual-protocol",
    WBTC: "wrapped-bitcoin",
    STETH: "staked-ether",
    WETH: "weth",
    FDUSD: "first-digital-usd",
    PYUSD: "paypal-usd",
    THETA: "theta-token",
    FTM: "fantom",
    CRO: "crypto-com-chain",
    OKB: "okb",
    LEO: "leo-token",
    QNT: "quant-network",
    EOS: "eos",
    XTZ: "tezos",
    ZEC: "zcash",
    COMP: "compound-governance-token",
    SNX: "havven",
    "1INCH": "1inch",
    ENS: "ethereum-name-service",
    APE: "apecoin",
    GALA: "gala",
    CHZ: "chiliz",
    CAKE: "pancakeswap-token",
    SUSHI: "sushi",
    DYDX: "dydx-chain",
    GMX: "gmx",
    JTO: "jito-governance-token",
    STRK: "starknet",
    MNT: "mantle",
    BLUR: "blur",
  };
  return map[base] ?? null;
}

function binancePair(symbol: string): string | null {
  const base = symbol.toUpperCase().replace(/-USD$|-USDT$/, "");
  const supported = [
    "BTC", "ETH", "SOL", "XRP", "ADA", "DOGE", "AVAX", "DOT", "LINK", "BNB", "LTC", "UNI", "ATOM", "NEAR",
    "APT", "ARB", "OP", "SUI", "SEI", "TRX", "SHIB", "PEPE", "WIF", "BONK", "AAVE", "MKR", "CRV", "LDO",
    "FET", "INJ", "TIA", "FIL", "ICP", "ALGO", "XLM", "ETC", "BCH", "STX", "IMX", "GRT", "SAND", "MANA",
    "AXS", "FLOW", "EGLD", "WLD", "JUP", "PYTH", "RUNE", "TON", "ENA", "PENDLE", "RENDER", "TAO", "HYPE",
    "FLOKI", "NOT", "ORDI", "ARKM", "W", "STRK", "MANTA", "ALT", "PIXEL", "PORTAL", "JTO", "DYDX", "GMX",
    "CAKE", "SUI", "ORDI",
  ];
  if (!supported.includes(base)) return null;
  return `${base}USDT`;
}

async function yahooChartQuote(symbol: string, host: string, label: string): Promise<SourceQuote | null> {
  try {
    const chartUrl = `${host}/${encodeURIComponent(symbol)}?range=5d&interval=1d`;
    const chartRes = await outbound(chartUrl, { headers, next: { revalidate: 30 } });
    if (!chartRes.ok) return null;
    const chartData = await chartRes.json();
    const result = chartData?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta?.regularMarketPrice && !meta?.previousClose) return null;

    const price = num(meta.regularMarketPrice ?? meta.previousClose);
    const previousClose = num(meta.chartPreviousClose ?? meta.previousClose, price);
    const change = price - previousClose;
    const changePercent = previousClose ? (change / previousClose) * 100 : 0;
    const quote = result?.indicators?.quote?.[0] ?? {};
    const opens: number[] = (quote.open ?? []).filter((v: unknown) => num(v) > 0);
    const highs: number[] = (quote.high ?? []).filter((v: unknown) => num(v) > 0);
    const lows: number[] = (quote.low ?? []).filter((v: unknown) => num(v) > 0);
    const volumes: number[] = (quote.volume ?? []).filter((v: unknown) => num(v) >= 0);

    return {
      source: label,
      symbol: meta.symbol || symbol.toUpperCase(),
      price,
      change,
      changePercent,
      open: num(opens.at(-1), price),
      high: num(highs.at(-1), price),
      low: num(lows.at(-1), price),
      previousClose,
      volume: num(volumes.at(-1)),
      marketCap: 0,
      currency: meta.currency ?? "USD",
      name: meta.longName || meta.shortName || meta.symbol || symbol.toUpperCase(),
      exchange: meta.exchangeName || meta.fullExchangeName || "",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchYahooQuote(symbol: string): Promise<SourceQuote | null> {
  const primary = await yahooChartQuote(symbol, YAHOO_CHART, "Yahoo Finance");
  if (primary) return primary;

  try {
    const url = `${YAHOO_QUOTE}?symbols=${encodeURIComponent(symbol)}`;
    const res = await outbound(url, { headers, next: { revalidate: 30 } });
    if (!res.ok) return null;
    const data = await res.json();
    const q = data?.quoteResponse?.result?.[0];
    if (!q) return null;
    return {
      source: "Yahoo Finance",
      symbol: q.symbol,
      price: num(q.regularMarketPrice),
      change: num(q.regularMarketChange),
      changePercent: num(q.regularMarketChangePercent),
      open: num(q.regularMarketOpen),
      high: num(q.regularMarketDayHigh),
      low: num(q.regularMarketDayLow),
      previousClose: num(q.regularMarketPreviousClose),
      volume: num(q.regularMarketVolume),
      marketCap: num(q.marketCap),
      currency: q.currency ?? "USD",
      name: q.longName || q.shortName || q.symbol,
      exchange: q.fullExchangeName || q.exchange || "",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchYahooMirrorQuote(symbol: string): Promise<SourceQuote | null> {
  return yahooChartQuote(symbol, YAHOO_CHART_MIRROR, "Yahoo Mirror");
}

export async function fetchYahooHistory(
  symbol: string,
  range = "3mo",
  interval = "1d",
): Promise<Candle[]> {
  const safeRange = parseHistoryRange(range);
  const safeInterval = parseHistoryInterval(interval);
  const cacheKey = `history:${symbol.toUpperCase()}:${safeRange}:${safeInterval}`;

  const cached = await getOrFetchWithCache<Candle[]>(cacheKey, 120, async () => {
    for (const host of [YAHOO_CHART, YAHOO_CHART_MIRROR]) {
      try {
        const url = `${host}/${encodeURIComponent(symbol)}?range=${safeRange}&interval=${safeInterval}&includePrePost=false`;
        const res = await outbound(url, { headers, next: { revalidate: 60 } });
        if (!res.ok) continue;
        const data = await res.json();
        const result = data?.chart?.result?.[0];
        if (!result) continue;
        const timestamps: number[] = result.timestamp ?? [];
        const quote = result.indicators?.quote?.[0] ?? {};
        const candles = timestamps
          .map((t, i) => ({
            time: t * 1000,
            open: num(quote.open?.[i]),
            high: num(quote.high?.[i]),
            low: num(quote.low?.[i]),
            close: num(quote.close?.[i]),
            volume: num(quote.volume?.[i]),
          }))
          .filter((c) => c.close > 0);
        if (candles.length) return candles;
      } catch {
        /* try next host */
      }
    }
    return [];
  });

  return cached || [];
}

export async function fetchStooqQuote(symbol: string): Promise<SourceQuote | null> {
  if (symbol.startsWith("^") || symbol.includes("=") || isCryptoSymbol(symbol)) return null;
  try {
    const ticker = symbol.includes(".") ? symbol.toLowerCase() : `${symbol.toLowerCase()}.us`;
    const url = `${STOOQ}?s=${encodeURIComponent(ticker)}&f=sd2t2ohlcv&h&e=csv`;
    const res = await outbound(url, { headers, next: { revalidate: 30 } });
    if (!res.ok) return null;
    const text = await res.text();
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return null;
    const cols = lines[1].split(",");
    const close = num(cols[6]);
    if (!close || cols[6] === "N/D") return null;
    const open = num(cols[3]);
    const high = num(cols[4]);
    const low = num(cols[5]);
    return {
      source: "Stooq",
      symbol: symbol.toUpperCase(),
      price: close,
      change: close - open,
      changePercent: open ? ((close - open) / open) * 100 : 0,
      open,
      high,
      low,
      previousClose: open,
      volume: num(cols[7]),
      marketCap: 0,
      currency: "USD",
      name: symbol.toUpperCase(),
      exchange: "Stooq",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchFinnhubQuote(symbol: string): Promise<SourceQuote | null> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key || isCryptoSymbol(symbol) || symbol.startsWith("^")) return null;
  try {
    const [quoteRes, profileRes] = await Promise.all([
      outbound(`${FINNHUB}/quote?symbol=${encodeURIComponent(symbol)}&token=${key}`, {
        next: { revalidate: 30 },
      }),
      outbound(`${FINNHUB}/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${key}`, {
        next: { revalidate: 3600 },
      }),
    ]);
    if (!quoteRes.ok) return null;
    const q = await quoteRes.json();
    const profile = profileRes.ok ? await profileRes.json() : {};
    if (!q || !q.c) return null;
    return {
      source: "Finnhub",
      symbol: symbol.toUpperCase(),
      price: num(q.c),
      change: num(q.d),
      changePercent: num(q.dp),
      open: num(q.o),
      high: num(q.h),
      low: num(q.l),
      previousClose: num(q.pc),
      volume: 0,
      marketCap: num(profile.marketCapitalization) * 1_000_000,
      currency: profile.currency ?? "USD",
      name: profile.name || symbol.toUpperCase(),
      exchange: profile.exchange || "Finnhub",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchAlphaVantageQuote(symbol: string): Promise<SourceQuote | null> {
  const key = process.env.ALPHA_VANTAGE_API_KEY;
  if (!key || isCryptoSymbol(symbol) || symbol.startsWith("^") || symbol.includes("=")) return null;
  try {
    const url = `${ALPHA_VANTAGE}?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${key}`;
    const res = await outbound(url, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    const data = await res.json();
    const q = data?.["Global Quote"];
    if (!q || !q["05. price"]) return null;
    const price = num(q["05. price"]);
    const previousClose = num(q["08. previous close"], price);
    const change = num(q["09. change"], price - previousClose);
    const changePercent = num(String(q["10. change percent"] || "").replace("%", ""), 0);
    return {
      source: "Alpha Vantage",
      symbol: symbol.toUpperCase(),
      price,
      change,
      changePercent,
      open: num(q["02. open"], price),
      high: num(q["03. high"], price),
      low: num(q["04. low"], price),
      previousClose,
      volume: num(q["06. volume"]),
      marketCap: 0,
      currency: "USD",
      name: symbol.toUpperCase(),
      exchange: "Alpha Vantage",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchCoinGeckoQuote(symbol: string): Promise<SourceQuote | null> {
  const id = cryptoIdFromSymbol(symbol);
  if (!id) return null;
  try {
    const url = `${COINGECKO}/simple/price?ids=${id}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`;
    const res = await outbound(url, { headers, next: { revalidate: 30 } });
    if (!res.ok) return null;
    const data = await res.json();
    const row = data?.[id];
    if (!row?.usd) return null;
    const price = num(row.usd);
    const changePercent = num(row.usd_24h_change);
    const change = price * (changePercent / 100);
    return {
      source: "CoinGecko",
      symbol: symbol.toUpperCase(),
      price,
      change,
      changePercent,
      open: price - change,
      high: price,
      low: price,
      previousClose: price - change,
      volume: num(row.usd_24h_vol),
      marketCap: 0,
      currency: "USD",
      name: id.replace(/-/g, " "),
      exchange: "CoinGecko",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchBinanceQuote(symbol: string): Promise<SourceQuote | null> {
  const pair = binancePair(symbol);
  if (!pair) return null;
  try {
    const [priceRes, statsRes] = await Promise.all([
      outbound(`${BINANCE}/ticker/price?symbol=${pair}`, { next: { revalidate: 15 } }),
      outbound(`${BINANCE}/ticker/24hr?symbol=${pair}`, { next: { revalidate: 30 } }),
    ]);
    if (!priceRes.ok) return null;
    const priceData = await priceRes.json();
    const stats = statsRes.ok ? await statsRes.json() : {};
    const price = num(priceData.price);
    if (!price) return null;
    const changePercent = num(stats.priceChangePercent);
    const change = num(stats.priceChange, price * (changePercent / 100));
    return {
      source: "Binance",
      symbol: symbol.toUpperCase(),
      price,
      change,
      changePercent,
      open: num(stats.openPrice, price - change),
      high: num(stats.highPrice, price),
      low: num(stats.lowPrice, price),
      previousClose: num(stats.prevClosePrice, price - change),
      volume: num(stats.volume),
      marketCap: 0,
      currency: "USD",
      name: pair.replace("USDT", ""),
      exchange: "Binance",
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function searchSymbols(query: string) {
  try {
    const url = `${YAHOO_SEARCH}?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const res = await outbound(url, { headers, next: { revalidate: 120 } });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.quotes ?? [])
      .filter((q: { quoteType?: string; symbol?: string }) =>
        ["EQUITY", "ETF", "INDEX", "CRYPTOCURRENCY", "MUTUALFUND"].includes(q.quoteType ?? "") &&
        isValidSymbol(String(q.symbol ?? "").toUpperCase()),
      )
      .map(
        (q: {
          symbol: string;
          shortname?: string;
          longname?: string;
          exchDisp?: string;
          quoteType?: string;
        }) => ({
          symbol: q.symbol,
          name: q.longname || q.shortname || q.symbol,
          exchange: q.exchDisp || "",
          type: q.quoteType || "EQUITY",
        }),
      );
  } catch {
    return [];
  }
}

export async function fetchNews(symbol: string): Promise<NewsItem[]> {
  const cacheKey = `news:${symbol.toUpperCase()}`;
  const cached = await getOrFetchWithCache<NewsItem[]>(cacheKey, 300, async () => {
    const items: NewsItem[] = [];

    try {
      const url = `${YAHOO_NEWS}?q=${encodeURIComponent(symbol)}&quotesCount=0&newsCount=12`;
      const res = await outbound(url, { headers, next: { revalidate: 300 } });
      if (res.ok) {
        const data = await res.json();
        for (const n of data.news ?? []) {
          const link = safeHttpUrl(n.link);
          if (!link || !n.title) continue;
          items.push({
            source: n.publisher || "Yahoo Finance",
            title: String(n.title).slice(0, 280),
            url: link,
            publishedAt: n.providerPublishTime
              ? new Date(n.providerPublishTime * 1000).toISOString()
              : new Date().toISOString(),
            summary: String(n.summary || "").slice(0, 500),
          });
        }
      }
    } catch {
      /* ignore */
    }

    const key = process.env.FINNHUB_API_KEY;
    if (key && !isCryptoSymbol(symbol)) {
      try {
        const to = Math.floor(Date.now() / 1000);
        const from = to - 7 * 24 * 3600;
        const res = await outbound(
          `${FINNHUB}/company-news?symbol=${encodeURIComponent(symbol)}&from=${new Date(from * 1000).toISOString().slice(0, 10)}&to=${new Date(to * 1000).toISOString().slice(0, 10)}&token=${key}`,
          { next: { revalidate: 300 } },
        );
        if (res.ok) {
          const data = await res.json();
          for (const n of (data ?? []).slice(0, 10)) {
            const link = safeHttpUrl(n.url);
            if (!link || !n.headline) continue;
            items.push({
              source: n.source || "Finnhub",
              title: String(n.headline).slice(0, 280),
              url: link,
              publishedAt: new Date(n.datetime * 1000).toISOString(),
              summary: String(n.summary || "").slice(0, 500),
            });
          }
        }
      } catch {
        /* ignore */
      }
    }

    const seen = new Set<string>();
    return items
      .filter((i) => {
        const k = i.title.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 12);
  });

  return cached || [];
}

export async function aggregateQuote(symbol: string): Promise<Quote | null> {
  const sym = symbol.toUpperCase().trim();
  if (!isValidSymbol(sym)) return null;

  return getOrFetchWithCache<Quote>(`quote:${sym}`, 15, async () => {
    const isCrypto = isCryptoSymbol(sym);

    // Smart provider dispatch: avoid querying crypto endpoints for equities and vice versa
    const fetchPromises: Promise<SourceQuote | null>[] = isCrypto
      ? [
          fetchCoinGeckoQuote(sym),
          fetchBinanceQuote(sym),
          fetchYahooQuote(sym),
        ]
      : [
          fetchYahooQuote(sym),
          fetchYahooMirrorQuote(sym),
          fetchStooqQuote(sym),
          fetchFinnhubQuote(sym),
          fetchAlphaVantageQuote(sym),
        ];

    const results = await Promise.all(fetchPromises);
    const sources = results.filter(Boolean) as SourceQuote[];
    if (!sources.length) return null;

    const primary = sources[0];
    const prices = sources.map((s) => s.price).filter((p) => p > 0);
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
    const spread =
      prices.length > 1 ? ((Math.max(...prices) - Math.min(...prices)) / avgPrice) * 100 : 0;

    return {
      ...primary,
      price: avgPrice,
      sources,
      consensus: {
        average: avgPrice,
        min: Math.min(...prices),
        max: Math.max(...prices),
        spreadPercent: spread,
        count: prices.length,
      },
    };
  });
}

export function listSourceCatalog(): SourceStatus[] {
  return [
    {
      id: "yahoo",
      name: "Yahoo Finance",
      kind: "free",
      enabled: true,
      description: "Equities, ETFs, indices, crypto",
    },
    {
      id: "yahoo-mirror",
      name: "Yahoo Mirror",
      kind: "free",
      enabled: true,
      description: "Secondary Yahoo chart host",
    },
    {
      id: "stooq",
      name: "Stooq",
      kind: "free",
      enabled: true,
      description: "End-of-day US equities",
    },
    {
      id: "coingecko",
      name: "CoinGecko",
      kind: "free",
      enabled: true,
      description: "Crypto spot prices",
    },
    {
      id: "binance",
      name: "Binance",
      kind: "free",
      enabled: true,
      description: "Crypto exchange ticker",
    },
    {
      id: "finnhub",
      name: "Finnhub",
      kind: "optional",
      enabled: Boolean(process.env.FINNHUB_API_KEY),
      description: "Quotes + company news",
    },
    {
      id: "alpha",
      name: "Alpha Vantage",
      kind: "optional",
      enabled: Boolean(process.env.ALPHA_VANTAGE_API_KEY),
      description: "Global equity quotes",
    },
  ];
}
