export type CatalogItem = {
  symbol: string;
  name: string;
  category: CatalogCategory;
};

export type CatalogCategory =
  | "Mega Cap"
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

/** Curated universe users can browse and search locally. */
export const MARKET_CATALOG: CatalogItem[] = [
  // Mega Cap
  { symbol: "AAPL", name: "Apple", category: "Mega Cap" },
  { symbol: "MSFT", name: "Microsoft", category: "Mega Cap" },
  { symbol: "GOOGL", name: "Alphabet", category: "Mega Cap" },
  { symbol: "AMZN", name: "Amazon", category: "Mega Cap" },
  { symbol: "NVDA", name: "NVIDIA", category: "Mega Cap" },
  { symbol: "META", name: "Meta Platforms", category: "Mega Cap" },
  { symbol: "TSLA", name: "Tesla", category: "Mega Cap" },
  { symbol: "BRK-B", name: "Berkshire Hathaway", category: "Mega Cap" },
  { symbol: "AVGO", name: "Broadcom", category: "Mega Cap" },
  { symbol: "LLY", name: "Eli Lilly", category: "Mega Cap" },

  // Tech
  { symbol: "ORCL", name: "Oracle", category: "Tech" },
  { symbol: "CRM", name: "Salesforce", category: "Tech" },
  { symbol: "ADBE", name: "Adobe", category: "Tech" },
  { symbol: "CSCO", name: "Cisco", category: "Tech" },
  { symbol: "IBM", name: "IBM", category: "Tech" },
  { symbol: "INTC", name: "Intel", category: "Tech" },
  { symbol: "QCOM", name: "Qualcomm", category: "Tech" },
  { symbol: "TXN", name: "Texas Instruments", category: "Tech" },
  { symbol: "AMD", name: "AMD", category: "Tech" },
  { symbol: "MU", name: "Micron", category: "Tech" },
  { symbol: "NOW", name: "ServiceNow", category: "Tech" },
  { symbol: "SHOP", name: "Shopify", category: "Tech" },
  { symbol: "XYZ", name: "Block", category: "Tech" },
  { symbol: "UBER", name: "Uber", category: "Tech" },
  { symbol: "ABNB", name: "Airbnb", category: "Tech" },
  { symbol: "SNAP", name: "Snap", category: "Tech" },
  { symbol: "PINS", name: "Pinterest", category: "Tech" },
  { symbol: "SPOT", name: "Spotify", category: "Tech" },

  // Semiconductors
  { symbol: "TSM", name: "TSMC", category: "Semiconductors" },
  { symbol: "ASML", name: "ASML", category: "Semiconductors" },
  { symbol: "AMAT", name: "Applied Materials", category: "Semiconductors" },
  { symbol: "LRCX", name: "Lam Research", category: "Semiconductors" },
  { symbol: "KLAC", name: "KLA", category: "Semiconductors" },
  { symbol: "ARM", name: "Arm Holdings", category: "Semiconductors" },
  { symbol: "SMCI", name: "Super Micro Computer", category: "Semiconductors" },
  { symbol: "MRVL", name: "Marvell", category: "Semiconductors" },
  { symbol: "ON", name: "ON Semiconductor", category: "Semiconductors" },
  { symbol: "NXPI", name: "NXP", category: "Semiconductors" },

  // Software
  { symbol: "PLTR", name: "Palantir", category: "Software" },
  { symbol: "SNOW", name: "Snowflake", category: "Software" },
  { symbol: "DDOG", name: "Datadog", category: "Software" },
  { symbol: "NET", name: "Cloudflare", category: "Software" },
  { symbol: "CRWD", name: "CrowdStrike", category: "Software" },
  { symbol: "PANW", name: "Palo Alto Networks", category: "Software" },
  { symbol: "ZS", name: "Zscaler", category: "Software" },
  { symbol: "TEAM", name: "Atlassian", category: "Software" },
  { symbol: "WDAY", name: "Workday", category: "Software" },
  { symbol: "INTU", name: "Intuit", category: "Software" },
  { symbol: "FTNT", name: "Fortinet", category: "Software" },
  { symbol: "MDB", name: "MongoDB", category: "Software" },

  // Consumer
  { symbol: "KO", name: "Coca-Cola", category: "Consumer" },
  { symbol: "PEP", name: "PepsiCo", category: "Consumer" },
  { symbol: "PG", name: "Procter & Gamble", category: "Consumer" },
  { symbol: "COST", name: "Costco", category: "Consumer" },
  { symbol: "WMT", name: "Walmart", category: "Consumer" },
  { symbol: "MCD", name: "McDonald's", category: "Consumer" },
  { symbol: "SBUX", name: "Starbucks", category: "Consumer" },
  { symbol: "NKE", name: "Nike", category: "Consumer" },
  { symbol: "DIS", name: "Disney", category: "Consumer" },
  { symbol: "NFLX", name: "Netflix", category: "Consumer" },
  { symbol: "CMCSA", name: "Comcast", category: "Consumer" },
  { symbol: "TGT", name: "Target", category: "Consumer" },

  // Retail
  { symbol: "HD", name: "Home Depot", category: "Retail" },
  { symbol: "LOW", name: "Lowe's", category: "Retail" },
  { symbol: "TJX", name: "TJX Companies", category: "Retail" },
  { symbol: "ROST", name: "Ross Stores", category: "Retail" },
  { symbol: "DG", name: "Dollar General", category: "Retail" },
  { symbol: "DLTR", name: "Dollar Tree", category: "Retail" },
  { symbol: "BBY", name: "Best Buy", category: "Retail" },
  { symbol: "ETSY", name: "Etsy", category: "Retail" },
  { symbol: "LULU", name: "Lululemon", category: "Retail" },
  { symbol: "ULTA", name: "Ulta Beauty", category: "Retail" },

  // Finance
  { symbol: "JPM", name: "JPMorgan Chase", category: "Finance" },
  { symbol: "BAC", name: "Bank of America", category: "Finance" },
  { symbol: "WFC", name: "Wells Fargo", category: "Finance" },
  { symbol: "GS", name: "Goldman Sachs", category: "Finance" },
  { symbol: "MS", name: "Morgan Stanley", category: "Finance" },
  { symbol: "C", name: "Citigroup", category: "Finance" },
  { symbol: "V", name: "Visa", category: "Finance" },
  { symbol: "MA", name: "Mastercard", category: "Finance" },
  { symbol: "AXP", name: "American Express", category: "Finance" },
  { symbol: "PYPL", name: "PayPal", category: "Finance" },
  { symbol: "SCHW", name: "Charles Schwab", category: "Finance" },
  { symbol: "BLK", name: "BlackRock", category: "Finance" },
  { symbol: "BX", name: "Blackstone", category: "Finance" },
  { symbol: "COIN", name: "Coinbase", category: "Finance" },
  { symbol: "HOOD", name: "Robinhood", category: "Finance" },

  // Healthcare
  { symbol: "UNH", name: "UnitedHealth", category: "Healthcare" },
  { symbol: "JNJ", name: "Johnson & Johnson", category: "Healthcare" },
  { symbol: "ABBV", name: "AbbVie", category: "Healthcare" },
  { symbol: "MRK", name: "Merck", category: "Healthcare" },
  { symbol: "PFE", name: "Pfizer", category: "Healthcare" },
  { symbol: "TMO", name: "Thermo Fisher", category: "Healthcare" },
  { symbol: "ABT", name: "Abbott", category: "Healthcare" },
  { symbol: "AMGN", name: "Amgen", category: "Healthcare" },
  { symbol: "GILD", name: "Gilead", category: "Healthcare" },
  { symbol: "BMY", name: "Bristol Myers", category: "Healthcare" },
  { symbol: "MDT", name: "Medtronic", category: "Healthcare" },
  { symbol: "ISRG", name: "Intuitive Surgical", category: "Healthcare" },
  { symbol: "VRTX", name: "Vertex", category: "Healthcare" },
  { symbol: "REGN", name: "Regeneron", category: "Healthcare" },

  // Energy
  { symbol: "XOM", name: "Exxon Mobil", category: "Energy" },
  { symbol: "CVX", name: "Chevron", category: "Energy" },
  { symbol: "COP", name: "ConocoPhillips", category: "Energy" },
  { symbol: "SLB", name: "Schlumberger", category: "Energy" },
  { symbol: "EOG", name: "EOG Resources", category: "Energy" },
  { symbol: "OXY", name: "Occidental", category: "Energy" },
  { symbol: "MPC", name: "Marathon Petroleum", category: "Energy" },
  { symbol: "PSX", name: "Phillips 66", category: "Energy" },
  { symbol: "VLO", name: "Valero", category: "Energy" },
  { symbol: "BP", name: "BP", category: "Energy" },
  { symbol: "SHEL", name: "Shell", category: "Energy" },

  // Industrials
  { symbol: "CAT", name: "Caterpillar", category: "Industrials" },
  { symbol: "DE", name: "Deere", category: "Industrials" },
  { symbol: "GE", name: "GE Aerospace", category: "Industrials" },
  { symbol: "HON", name: "Honeywell", category: "Industrials" },
  { symbol: "UPS", name: "UPS", category: "Industrials" },
  { symbol: "FDX", name: "FedEx", category: "Industrials" },
  { symbol: "BA", name: "Boeing", category: "Industrials" },
  { symbol: "LMT", name: "Lockheed Martin", category: "Industrials" },
  { symbol: "RTX", name: "RTX", category: "Industrials" },
  { symbol: "NOC", name: "Northrop Grumman", category: "Industrials" },
  { symbol: "UNP", name: "Union Pacific", category: "Industrials" },
  { symbol: "MMM", name: "3M", category: "Industrials" },

  // Auto & EV
  { symbol: "F", name: "Ford", category: "Auto & EV" },
  { symbol: "GM", name: "General Motors", category: "Auto & EV" },
  { symbol: "RIVN", name: "Rivian", category: "Auto & EV" },
  { symbol: "LCID", name: "Lucid", category: "Auto & EV" },
  { symbol: "NIO", name: "NIO", category: "Auto & EV" },
  { symbol: "XPEV", name: "XPeng", category: "Auto & EV" },
  { symbol: "LI", name: "Li Auto", category: "Auto & EV" },
  { symbol: "TM", name: "Toyota", category: "Auto & EV" },

  // Telecom & Media
  { symbol: "T", name: "AT&T", category: "Telecom & Media" },
  { symbol: "VZ", name: "Verizon", category: "Telecom & Media" },
  { symbol: "TMUS", name: "T-Mobile", category: "Telecom & Media" },
  { symbol: "PARA", name: "Paramount", category: "Telecom & Media" },
  { symbol: "WBD", name: "Warner Bros. Discovery", category: "Telecom & Media" },
  { symbol: "ROKU", name: "Roku", category: "Telecom & Media" },

  // ETFs
  { symbol: "SPY", name: "S&P 500 ETF", category: "ETFs" },
  { symbol: "QQQ", name: "Nasdaq 100 ETF", category: "ETFs" },
  { symbol: "DIA", name: "Dow Jones ETF", category: "ETFs" },
  { symbol: "IWM", name: "Russell 2000 ETF", category: "ETFs" },
  { symbol: "VTI", name: "Total Stock Market", category: "ETFs" },
  { symbol: "VOO", name: "Vanguard S&P 500", category: "ETFs" },
  { symbol: "VGT", name: "Vanguard Info Tech", category: "ETFs" },
  { symbol: "XLK", name: "Technology Select", category: "ETFs" },
  { symbol: "XLF", name: "Financial Select", category: "ETFs" },
  { symbol: "XLE", name: "Energy Select", category: "ETFs" },
  { symbol: "XLV", name: "Health Care Select", category: "ETFs" },
  { symbol: "ARKK", name: "ARK Innovation", category: "ETFs" },
  { symbol: "SOXX", name: "Semiconductor ETF", category: "ETFs" },
  { symbol: "SMH", name: "VanEck Semiconductor", category: "ETFs" },
  { symbol: "GLD", name: "Gold Shares", category: "ETFs" },
  { symbol: "SLV", name: "Silver Shares", category: "ETFs" },
  { symbol: "USO", name: "Oil Fund", category: "ETFs" },
  { symbol: "TLT", name: "20+ Year Treasury", category: "ETFs" },
  { symbol: "HYG", name: "High Yield Bond", category: "ETFs" },
  { symbol: "EEM", name: "Emerging Markets", category: "ETFs" },

  // Indices
  { symbol: "^GSPC", name: "S&P 500", category: "Indices" },
  { symbol: "^DJI", name: "Dow Jones", category: "Indices" },
  { symbol: "^IXIC", name: "Nasdaq Composite", category: "Indices" },
  { symbol: "^RUT", name: "Russell 2000", category: "Indices" },
  { symbol: "^VIX", name: "Volatility Index", category: "Indices" },
  { symbol: "^FTSE", name: "FTSE 100", category: "Indices" },
  { symbol: "^N225", name: "Nikkei 225", category: "Indices" },

  // Crypto
  { symbol: "BTC-USD", name: "Bitcoin", category: "Crypto" },
  { symbol: "ETH-USD", name: "Ethereum", category: "Crypto" },
  { symbol: "SOL-USD", name: "Solana", category: "Crypto" },
  { symbol: "XRP-USD", name: "XRP", category: "Crypto" },
  { symbol: "ADA-USD", name: "Cardano", category: "Crypto" },
  { symbol: "DOGE-USD", name: "Dogecoin", category: "Crypto" },
  { symbol: "AVAX-USD", name: "Avalanche", category: "Crypto" },
  { symbol: "DOT-USD", name: "Polkadot", category: "Crypto" },
  { symbol: "LINK-USD", name: "Chainlink", category: "Crypto" },
  { symbol: "MATIC-USD", name: "Polygon", category: "Crypto" },

  // Commodities
  { symbol: "GC=F", name: "Gold Futures", category: "Commodities" },
  { symbol: "SI=F", name: "Silver Futures", category: "Commodities" },
  { symbol: "CL=F", name: "Crude Oil", category: "Commodities" },
  { symbol: "NG=F", name: "Natural Gas", category: "Commodities" },
  { symbol: "HG=F", name: "Copper", category: "Commodities" },
  { symbol: "ZC=F", name: "Corn", category: "Commodities" },
  { symbol: "ZW=F", name: "Wheat", category: "Commodities" },

  // International
  { symbol: "BABA", name: "Alibaba", category: "International" },
  { symbol: "JD", name: "JD.com", category: "International" },
  { symbol: "PDD", name: "PDD Holdings", category: "International" },
  { symbol: "SONY", name: "Sony", category: "International" },
  { symbol: "SAP", name: "SAP", category: "International" },
  { symbol: "NVO", name: "Novo Nordisk", category: "International" },
  { symbol: "AZN", name: "AstraZeneca", category: "International" },
  { symbol: "UL", name: "Unilever", category: "International" },
  { symbol: "NESN.SW", name: "Nestlé", category: "International" },
  { symbol: "TCEHY", name: "Tencent", category: "International" },
  { symbol: "SNY", name: "Sanofi", category: "International" },
  { symbol: "RIO", name: "Rio Tinto", category: "International" },
];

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
  "JNJ",
  "WMT",
  "COST",
  "NFLX",
  "AMD",
  "PLTR",
  "SPY",
  "QQQ",
  "BTC-USD",
  "ETH-USD",
  "COIN",
  "BA",
];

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
    return { item, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.symbol.localeCompare(b.item.symbol));

  return scored.slice(0, limit).map((x) => x.item);
}

export function getByCategory(category: CatalogCategory | "All"): CatalogItem[] {
  if (category === "All") return MARKET_CATALOG;
  return MARKET_CATALOG.filter((i) => i.category === category);
}

export function catalogStats() {
  const byCategory = CATALOG_CATEGORIES.map((c) => ({
    category: c,
    count: MARKET_CATALOG.filter((i) => i.category === c).length,
  }));
  return { total: MARKET_CATALOG.length, byCategory };
}
