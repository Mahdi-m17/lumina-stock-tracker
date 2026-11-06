import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const csvPath = path.join(root, "scripts", "us-tickers.csv");

const SOCIAL = [
  ["GME", "GameStop", "Social"],
  ["AMC", "AMC Entertainment", "Social"],
  ["DJT", "Trump Media", "Social"],
  ["RDDT", "Reddit", "Social"],
  ["SNAP", "Snap", "Social"],
  ["PINS", "Pinterest", "Social"],
  ["RBLX", "Roblox", "Social"],
  ["U", "Unity Software", "Social"],
  ["SOFI", "SoFi", "Finance"],
  ["HOOD", "Robinhood", "Finance"],
  ["PLTR", "Palantir", "Software"],
  ["COIN", "Coinbase", "Finance"],
  ["MSTR", "MicroStrategy", "Tech"],
  ["MARA", "Marathon Digital", "Crypto"],
  ["RIOT", "Riot Platforms", "Crypto"],
  ["CLSK", "CleanSpark", "Crypto"],
  ["HUT", "Hut 8", "Crypto"],
  ["IREN", "Iris Energy", "Crypto"],
  ["WULF", "TeraWulf", "Crypto"],
  ["CIFR", "Cipher Mining", "Crypto"],
  ["BTBT", "Bit Digital", "Crypto"],
  ["NIO", "NIO", "Auto & EV"],
  ["RIVN", "Rivian", "Auto & EV"],
  ["LCID", "Lucid", "Auto & EV"],
  ["XPEV", "XPeng", "Auto & EV"],
  ["LI", "Li Auto", "Auto & EV"],
  ["F", "Ford", "Auto & EV"],
  ["GM", "General Motors", "Auto & EV"],
  ["TSLA", "Tesla", "Mega Cap"],
  ["SPCE", "Virgin Galactic", "Social"],
  ["BB", "BlackBerry", "Social"],
  ["NOK", "Nokia", "Telecom & Media"],
  ["CLOV", "Clover Health", "Healthcare"],
  ["DKNG", "DraftKings", "Social"],
  ["PENN", "PENN Entertainment", "Social"],
  ["WYNN", "Wynn Resorts", "Consumer"],
  ["MGM", "MGM Resorts", "Consumer"],
  ["LVS", "Las Vegas Sands", "Consumer"],
  ["CZR", "Caesars Entertainment", "Consumer"],
  ["PTON", "Peloton", "Consumer"],
  ["BYND", "Beyond Meat", "Consumer"],
  ["SMCI", "Super Micro Computer", "Semiconductors"],
  ["ARM", "Arm Holdings", "Semiconductors"],
  ["AI", "C3.ai", "Software"],
  ["PATH", "UiPath", "Software"],
  ["BBAI", "BigBear.ai", "Software"],
  ["SOUN", "SoundHound AI", "Software"],
  ["IONQ", "IonQ", "Tech"],
  ["RGTI", "Rigetti", "Tech"],
  ["QUBT", "Quantum Computing", "Tech"],
  ["QBTS", "D-Wave Quantum", "Tech"],
  ["OKLO", "Oklo", "Energy"],
  ["SMR", "NuScale Power", "Energy"],
  ["ASTS", "AST SpaceMobile", "Telecom & Media"],
  ["RKLB", "Rocket Lab", "Industrials"],
  ["LUNR", "Intuitive Machines", "Industrials"],
  ["JOBY", "Joby Aviation", "Auto & EV"],
  ["ACHR", "Archer Aviation", "Auto & EV"],
  ["EVGO", "EVgo", "Auto & EV"],
  ["CHPT", "ChargePoint", "Auto & EV"],
  ["QS", "QuantumScape", "Auto & EV"],
  ["PLUG", "Plug Power", "Energy"],
  ["ENPH", "Enphase", "Energy"],
  ["SEDG", "SolarEdge", "Energy"],
  ["FSLR", "First Solar", "Energy"],
  ["RUN", "Sunrun", "Energy"],
  ["BE", "Bloom Energy", "Energy"],
  ["CRSP", "CRISPR Therapeutics", "Healthcare"],
  ["NTLA", "Intellia", "Healthcare"],
  ["MRNA", "Moderna", "Healthcare"],
  ["BNTX", "BioNTech", "Healthcare"],
  ["NVAX", "Novavax", "Healthcare"],
  ["LYFT", "Lyft", "Tech"],
  ["DASH", "DoorDash", "Consumer"],
  ["ABNB", "Airbnb", "Consumer"],
  ["UBER", "Uber", "Tech"],
  ["SPOT", "Spotify", "Telecom & Media"],
  ["ROKU", "Roku", "Telecom & Media"],
  ["FUBO", "fuboTV", "Telecom & Media"],
  ["MTCH", "Match Group", "Social"],
  ["BMBL", "Bumble", "Social"],
  ["NYT", "New York Times", "Telecom & Media"],
  ["WBD", "Warner Bros. Discovery", "Telecom & Media"],
  ["PARA", "Paramount", "Telecom & Media"],
  ["NFLX", "Netflix", "Consumer"],
  ["DIS", "Disney", "Consumer"],
  ["KO", "Coca-Cola", "Consumer"],
  ["PEP", "PepsiCo", "Consumer"],
  ["MCD", "McDonald's", "Consumer"],
  ["SBUX", "Starbucks", "Consumer"],
  ["NKE", "Nike", "Consumer"],
  ["WMT", "Walmart", "Consumer"],
  ["TGT", "Target", "Retail"],
  ["COST", "Costco", "Consumer"],
  ["HD", "Home Depot", "Retail"],
  ["LOW", "Lowe's", "Retail"],
  ["T", "AT&T", "Telecom & Media"],
  ["VZ", "Verizon", "Telecom & Media"],
  ["TMUS", "T-Mobile", "Telecom & Media"],
  ["BA", "Boeing", "Industrials"],
  ["DAL", "Delta Air Lines", "Industrials"],
  ["UAL", "United Airlines", "Industrials"],
  ["AAL", "American Airlines", "Industrials"],
  ["LUV", "Southwest Airlines", "Industrials"],
  ["CMG", "Chipotle", "Consumer"],
  ["YUM", "Yum! Brands", "Consumer"],
  ["DPZ", "Domino's", "Consumer"],
  ["WING", "Wingstop", "Consumer"],
  ["SHAK", "Shake Shack", "Consumer"],
  ["XYZ", "Block", "Tech"],
  ["PYPL", "PayPal", "Finance"],
  ["AAPL", "Apple", "Mega Cap"],
  ["MSFT", "Microsoft", "Mega Cap"],
  ["GOOGL", "Alphabet", "Mega Cap"],
  ["AMZN", "Amazon", "Mega Cap"],
  ["NVDA", "NVIDIA", "Mega Cap"],
  ["META", "Meta Platforms", "Mega Cap"],
  ["BRK-B", "Berkshire Hathaway", "Mega Cap"],
];

const SEMIS = new Set([
  "NVDA","AVGO","TSM","ASML","AMD","INTC","QCOM","TXN","AMAT","LRCX","KLAC","MU","ARM","SMCI","MRVL","ON","NXPI","ADI","SNPS","CDNS","MPWR","MCHP","SWKS","QRVO","ENTG","TER","AMKR","CRUS","WOLF","LSCC","SLAB","ALGM","RMBS","POWI","DIOD","SMTC","FORM","ACLS","CAMT","VECO","UCTT","COHU","PLAB","ACMR","AMBA","HIMX","SIMO","SITM","SYNA","CRDO","ALAB","NVTS","GFS","STM","UMC","ASX","HIMX",
]);
const SOFTWARE = new Set([
  "CRM","NOW","SNOW","DDOG","NET","CRWD","PANW","ZS","TEAM","WDAY","INTU","FTNT","MDB","PLTR","ADBE","ORCL","SAP","SHOP","HUBS","OKTA","ESTC","CFLT","GTLB","BILL","PCTY","PAYC","TOST","APP","DOCU","ZM","TWLO","DBX","BOX","PATH","AI","S","CYBR","TENB","QLYS","VRNS","RPD","FROG","MNDY","ASAN","SMAR","DT","NEWR","SPLK","ANSS","ADSK","PTC","MANH","TYL","FICO","CPAY","SSNC","GEN","NTNX","ESTC",
]);
const AUTO = new Set(["TSLA","F","GM","RIVN","LCID","NIO","XPEV","LI","TM","HMC","STLA","RACE","MBLY","APTV","BWA","LEA","ALV","GNTX","VC","ADNT","THO","WGO","PII","HOG","NKLA","FFIE","GOEV","RIDE","PSNY","LOT","EVGO","CHPT","BLNK","QS","JOBY","ACHR"]);
const RETAIL = new Set(["HD","LOW","TJX","ROST","DG","DLTR","BBY","ETSY","LULU","ULTA","TGT","KR","ACI","CASY","SFM","OLLI","FIVE","BURL","ANF","AEO","GPS","GAP","URBN","VSCO","BBWI","WSM","RH","W","CHWY","CVNA","KMX","AN","PAG","LAD","ABG","SAH","GPI"]);
const HOUSEHOLD = new Set([
  "AAPL","MSFT","GOOGL","GOOG","AMZN","NVDA","META","TSLA","BRK-B","LLY","AVGO","JPM","V","MA","UNH","XOM","JNJ","WMT","PG","KO","PEP","COST","HD","MCD","NFLX","DIS","NKE","SBUX","T","VZ","PFE","MRK","ABBV","CVX","BAC","WFC","C","GS","MS","F","GM","BA","GE","IBM","INTC","AMD","CSCO","ORCL","CRM",
]);

const ETFS = [
  ["SPY","S&P 500 ETF","ETFs"],
  ["QQQ","Nasdaq 100 ETF","ETFs"],
  ["DIA","Dow Jones ETF","ETFs"],
  ["IWM","Russell 2000 ETF","ETFs"],
  ["VTI","Total Stock Market","ETFs"],
  ["VOO","Vanguard S&P 500","ETFs"],
  ["VGT","Vanguard Info Tech","ETFs"],
  ["XLK","Technology Select","ETFs"],
  ["XLF","Financial Select","ETFs"],
  ["XLE","Energy Select","ETFs"],
  ["XLV","Health Care Select","ETFs"],
  ["XLI","Industrial Select","ETFs"],
  ["XLY","Consumer Discretionary","ETFs"],
  ["XLP","Consumer Staples","ETFs"],
  ["XLU","Utilities Select","ETFs"],
  ["XLB","Materials Select","ETFs"],
  ["XLRE","Real Estate Select","ETFs"],
  ["XLC","Communication Services","ETFs"],
  ["ARKK","ARK Innovation","ETFs"],
  ["ARKW","ARK Next Gen Internet","ETFs"],
  ["ARKG","ARK Genomic","ETFs"],
  ["ARKF","ARK Fintech","ETFs"],
  ["ARKQ","ARK Autonomous","ETFs"],
  ["SOXX","Semiconductor ETF","ETFs"],
  ["SMH","VanEck Semiconductor","ETFs"],
  ["XBI","Biotech ETF","ETFs"],
  ["IBB","Nasdaq Biotech","ETFs"],
  ["KWEB","China Internet","ETFs"],
  ["GLD","Gold Shares","ETFs"],
  ["IAU","iShares Gold","ETFs"],
  ["SLV","Silver Shares","ETFs"],
  ["USO","Oil Fund","ETFs"],
  ["UNG","Natural Gas Fund","ETFs"],
  ["TLT","20+ Year Treasury","ETFs"],
  ["IEF","7-10 Year Treasury","ETFs"],
  ["SHY","1-3 Year Treasury","ETFs"],
  ["HYG","High Yield Bond","ETFs"],
  ["LQD","Investment Grade Bond","ETFs"],
  ["BND","Total Bond Market","ETFs"],
  ["AGG","Core US Aggregate","ETFs"],
  ["TIP","TIPS Bond","ETFs"],
  ["EEM","Emerging Markets","ETFs"],
  ["EFA","EAFE ETF","ETFs"],
  ["VEA","Developed Markets","ETFs"],
  ["VWO","Emerging Markets Vanguard","ETFs"],
  ["IEMG","Core Emerging Markets","ETFs"],
  ["FXI","China Large-Cap","ETFs"],
  ["EWJ","Japan ETF","ETFs"],
  ["EWZ","Brazil ETF","ETFs"],
  ["INDA","India ETF","ETFs"],
  ["MCHI","China ETF","ETFs"],
  ["VGK","Europe ETF","ETFs"],
  ["EWU","United Kingdom ETF","ETFs"],
  ["EWG","Germany ETF","ETFs"],
  ["EWY","South Korea ETF","ETFs"],
  ["EWT","Taiwan ETF","ETFs"],
  ["BOTZ","Robotics & AI","ETFs"],
  ["ROBO","Robotics ETF","ETFs"],
  ["IRBO","Robotics & AI iShares","ETFs"],
  ["HACK","Cybersecurity ETF","ETFs"],
  ["CIBR","Nasdaq Cybersecurity","ETFs"],
  ["SKYY","Cloud Computing","ETFs"],
  ["WCLD","Cloud ETF","ETFs"],
  ["CLOU","Global X Cloud","ETFs"],
  ["FINX","Fintech ETF","ETFs"],
  ["BLOK","Blockchain ETF","ETFs"],
  ["BITO","Bitcoin Strategy","ETFs"],
  ["IBIT","iShares Bitcoin Trust","ETFs"],
  ["FBTC","Fidelity Bitcoin","ETFs"],
  ["ARKB","ARK 21Shares Bitcoin","ETFs"],
  ["BITB","Bitwise Bitcoin","ETFs"],
  ["ETHA","iShares Ethereum","ETFs"],
  ["FETH","Fidelity Ethereum","ETFs"],
  ["JEPQ","Nasdaq Covered Call","ETFs"],
  ["JEPI","S&P Covered Call","ETFs"],
  ["SCHD","Schwab Dividend","ETFs"],
  ["VIG","Dividend Appreciation","ETFs"],
  ["VYM","High Dividend Yield","ETFs"],
  ["DVY","Select Dividend","ETFs"],
  ["NOBL","Dividend Aristocrats","ETFs"],
  ["SPYD","S&P High Dividend","ETFs"],
  ["XOP","Oil & Gas Exploration","ETFs"],
  ["OIH","Oil Services","ETFs"],
  ["GDX","Gold Miners","ETFs"],
  ["GDXJ","Junior Gold Miners","ETFs"],
  ["TAN","Solar ETF","ETFs"],
  ["ICLN","Clean Energy","ETFs"],
  ["PBW","WilderHill Clean Energy","ETFs"],
  ["LIT","Lithium & Battery","ETFs"],
  ["REMX","Rare Earth/Strategic Metals","ETFs"],
  ["URA","Uranium ETF","ETFs"],
  ["URNM","Uranium Miners","ETFs"],
  ["JETS","Airlines ETF","ETFs"],
  ["XRT","Retail ETF","ETFs"],
  ["ITB","Home Construction","ETFs"],
  ["XHB","Homebuilders","ETFs"],
  ["KRE","Regional Banks","ETFs"],
  ["KBE","Bank ETF","ETFs"],
  ["IYR","US Real Estate","ETFs"],
  ["VNQ","Real Estate Vanguard","ETFs"],
  ["IYR","US Real Estate","ETFs"],
  ["TQQQ","UltraPro QQQ","ETFs"],
  ["SQQQ","UltraPro Short QQQ","ETFs"],
  ["SPXL","Direxion Bull 3x","ETFs"],
  ["SPXS","Direxion Bear 3x","ETFs"],
  ["SOXL","Semis Bull 3x","ETFs"],
  ["SOXS","Semis Bear 3x","ETFs"],
  ["UVXY","Short-Term VIX","ETFs"],
  ["VXX","VIX Short-Term","ETFs"],
];

const INDICES = [
  ["^GSPC","S&P 500","Indices"],
  ["^DJI","Dow Jones","Indices"],
  ["^IXIC","Nasdaq Composite","Indices"],
  ["^RUT","Russell 2000","Indices"],
  ["^VIX","Volatility Index","Indices"],
  ["^FTSE","FTSE 100","Indices"],
  ["^N225","Nikkei 225","Indices"],
  ["^HSI","Hang Seng","Indices"],
  ["^GDAXI","DAX","Indices"],
  ["^FCHI","CAC 40","Indices"],
];

const COMMODITIES = [
  ["GC=F","Gold Futures","Commodities"],
  ["SI=F","Silver Futures","Commodities"],
  ["CL=F","Crude Oil","Commodities"],
  ["NG=F","Natural Gas","Commodities"],
  ["HG=F","Copper","Commodities"],
  ["ZC=F","Corn","Commodities"],
  ["ZW=F","Wheat","Commodities"],
  ["ZS=F","Soybean Futures","Commodities"],
  ["KC=F","Coffee Futures","Commodities"],
  ["CT=F","Cotton Futures","Commodities"],
  ["PL=F","Platinum Futures","Commodities"],
  ["PA=F","Palladium Futures","Commodities"],
  ["RB=F","RBOB Gasoline","Commodities"],
  ["HO=F","Heating Oil","Commodities"],
];

const INTERNATIONAL = [
  ["BABA","Alibaba","International"],
  ["JD","JD.com","International"],
  ["PDD","PDD Holdings","International"],
  ["SONY","Sony","International"],
  ["SAP","SAP","International"],
  ["NVO","Novo Nordisk","International"],
  ["AZN","AstraZeneca","International"],
  ["UL","Unilever","International"],
  ["TCEHY","Tencent","International"],
  ["SNY","Sanofi","International"],
  ["RIO","Rio Tinto","International"],
  ["SHEL","Shell","International"],
  ["BP","BP","International"],
  ["TM","Toyota","International"],
  ["HMC","Honda","International"],
  ["SMFG","Sumitomo Mitsui","International"],
  ["INFY","Infosys","International"],
  ["WIT","Wipro","International"],
  ["MELI","MercadoLibre","International"],
  ["SE","Sea Limited","International"],
  ["GRAB","Grab Holdings","International"],
  ["TSM","TSMC","International"],
  ["ASML","ASML","International"],
  ["SHOP","Shopify","International"],
  ["NU","Nu Holdings","International"],
  ["VALE","Vale","International"],
  ["PBR","Petrobras","International"],
  ["ITUB","Itau Unibanco","International"],
  ["BBD","Banco Bradesco","International"],
  ["RELX","RELX","International"],
  ["HSBC","HSBC","International"],
  ["GSK","GSK","International"],
  ["DEO","Diageo","International"],
  ["BTI","British American Tobacco","International"],
  ["NGG","National Grid","International"],
  ["SONY","Sony","International"],
  ["SNE","Sony (legacy)","International"],
  ["NTDOY","Nintendo","International"],
  ["SFTBY","SoftBank","International"],
  ["TOYOF","Toyota OTC","International"],
  ["NSRGY","Nestlé ADR","International"],
  ["RHHBY","Roche ADR","International"],
  ["NVS","Novartis","International"],
  ["ASML","ASML","International"],
  ["SAP","SAP","International"],
  ["SIEGY","Siemens ADR","International"],
  ["VWAGY","Volkswagen ADR","International"],
  ["BMWYY","BMW ADR","International"],
  ["DTEGY","Deutsche Telekom","International"],
  ["ADDYY","adidas ADR","International"],
  ["PPRUY","Kering ADR","International"],
  ["LVMUY","LVMH ADR","International"],
  ["HESAY","Hermès ADR","International"],
  ["CFRUY","Richemont","International"],
];

const CRYPTO = [
  ["BTC-USD","Bitcoin"],["ETH-USD","Ethereum"],["SOL-USD","Solana"],["XRP-USD","XRP"],
  ["ADA-USD","Cardano"],["DOGE-USD","Dogecoin"],["AVAX-USD","Avalanche"],["DOT-USD","Polkadot"],
  ["LINK-USD","Chainlink"],["MATIC-USD","Polygon"],["BNB-USD","BNB"],["LTC-USD","Litecoin"],
  ["UNI-USD","Uniswap"],["ATOM-USD","Cosmos"],["NEAR-USD","NEAR Protocol"],["APT-USD","Aptos"],
  ["ARB-USD","Arbitrum"],["OP-USD","Optimism"],["SUI-USD","Sui"],["TON-USD","Toncoin"],
  ["TRX-USD","TRON"],["SHIB-USD","Shiba Inu"],["PEPE-USD","Pepe"],["AAVE-USD","Aave"],
  ["MKR-USD","Maker"],["CRV-USD","Curve"],["LDO-USD","Lido DAO"],["RENDER-USD","Render"],
  ["FET-USD","Fetch.ai"],["INJ-USD","Injective"],["FIL-USD","Filecoin"],["ICP-USD","Internet Computer"],
  ["HBAR-USD","Hedera"],["VET-USD","VeChain"],["ALGO-USD","Algorand"],["XLM-USD","Stellar"],
  ["ETC-USD","Ethereum Classic"],["BCH-USD","Bitcoin Cash"],["STX-USD","Stacks"],["IMX-USD","Immutable"],
  ["GRT-USD","The Graph"],["SAND-USD","The Sandbox"],["MANA-USD","Decentraland"],["AXS-USD","Axie Infinity"],
  ["FLOW-USD","Flow"],["EGLD-USD","MultiversX"],["THETA-USD","Theta Network"],["FTM-USD","Fantom"],
  ["WLD-USD","Worldcoin"],["TAO-USD","Bittensor"],["SEI-USD","Sei"],["TIA-USD","Celestia"],
  ["JUP-USD","Jupiter"],["WIF-USD","dogwifhat"],["BONK-USD","Bonk"],["PYTH-USD","Pyth Network"],
  ["ONDO-USD","Ondo"],["ENA-USD","Ethena"],["MNT-USD","Mantle"],["CRO-USD","Cronos"],
  ["OKB-USD","OKB"],["KAS-USD","Kaspa"],["RUNE-USD","THORChain"],["QNT-USD","Quant"],
  ["EOS-USD","EOS"],["XTZ-USD","Tezos"],["ZEC-USD","Zcash"],["DASH-USD","Dash"],
  ["COMP-USD","Compound"],["SNX-USD","Synthetix"],["1INCH-USD","1inch"],["ENS-USD","Ethereum Name Service"],
  ["APE-USD","ApeCoin"],["GALA-USD","Gala"],["CHZ-USD","Chiliz"],["BAT-USD","Basic Attention Token"],
  ["CAKE-USD","PancakeSwap"],["SUSHI-USD","SushiSwap"],["YFI-USD","yearn.finance"],["DYDX-USD","dYdX"],
  ["GMX-USD","GMX"],["PENDLE-USD","Pendle"],["JTO-USD","Jito"],["STRK-USD","Starknet"],
  ["POL-USD","POL"],["USDT-USD","Tether"],["USDC-USD","USD Coin"],["DAI-USD","Dai"],
  ["HYPE-USD","Hyperliquid"],["EIGEN-USD","EigenLayer"],["ETHFI-USD","ether.fi"],["RAY-USD","Raydium"],
  ["JASMY-USD","JasmyCoin"],["AR-USD","Arweave"],["XMR-USD","Monero"],["FLOKI-USD","FLOKI"],
  ["POPCAT-USD","Popcat"],["VIRTUAL-USD","Virtuals Protocol"],["TRUMP-USD","Official Trump"],
  ["WBTC-USD","Wrapped Bitcoin"],["STETH-USD","Lido Staked ETH"],["PYUSD-USD","PayPal USD"],
  ["IBIT","iShares Bitcoin Trust"],["FBTC","Fidelity Bitcoin"],["ETHA","iShares Ethereum Trust"],
];

const JUNK = /preferred|depositary shares|notes due|warrant|right to|unit|bond|convertible|mandatory convertible|zones|trust preferred/i;

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift();
  if (!header) return [];
  const rows = [];
  for (const line of lines) {
    const cols = [];
    let cur = "";
    let inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (ch === "," && !inQ) {
        cols.push(cur);
        cur = "";
      } else cur += ch;
    }
    cols.push(cur);
    const [symbol, name, , marketCap, volume, industry] = cols;
    rows.push({
      symbol: (symbol || "").trim(),
      name: (name || "").trim(),
      marketCap: Number(marketCap) || 0,
      volume: Number(volume) || 0,
      industry: (industry || "").trim(),
    });
  }
  return rows;
}

function cleanSymbol(raw) {
  return raw.replace(/\//g, "-").replace(/\./g, "-").toUpperCase();
}

function cleanName(name) {
  return name
    .replace(/\s+Common Stock.*$/i, "")
    .replace(/\s+Class [A-Z].*$/i, "")
    .replace(/\s+Ordinary Shares.*$/i, "")
    .replace(/\s+American Depositary.*$/i, "")
    .replace(/\s+\(The\)$/i, "")
    .replace(/\s+Inc\.?$/i, "")
    .replace(/\s+Corporation$/i, "")
    .replace(/\s+Company$/i, "")
    .replace(/\s+plc\.?$/i, "")
    .replace(/\s+$/g, "")
    .trim() || name;
}

function mapIndustry(symbol, industry) {
  if (HOUSEHOLD.has(symbol) && ["AAPL","MSFT","GOOGL","GOOG","AMZN","NVDA","META","TSLA","BRK-B","LLY","AVGO"].includes(symbol)) {
    return "Mega Cap";
  }
  if (SEMIS.has(symbol)) return "Semiconductors";
  if (SOFTWARE.has(symbol)) return "Software";
  if (AUTO.has(symbol)) return "Auto & EV";
  if (RETAIL.has(symbol)) return "Retail";
  switch (industry) {
    case "Technology": return "Tech";
    case "Health Care": return "Healthcare";
    case "Finance": return "Finance";
    case "Energy": return "Energy";
    case "Industrials": return "Industrials";
    case "Consumer Discretionary": return "Consumer";
    case "Consumer Staples": return "Consumer";
    case "Telecommunications": return "Telecom & Media";
    case "Utilities": return "Industrials";
    case "Real Estate": return "Finance";
    case "Basic Materials": return "Industrials";
    default: return "Tech";
  }
}

function main() {
  const csv = fs.readFileSync(csvPath, "utf8");
  const rows = parseCsv(csv)
    .map((r) => ({ ...r, symbol: cleanSymbol(r.symbol) }))
    .filter((r) => {
      if (!/^[A-Z]{1,5}(-[A-Z])?$/.test(r.symbol)) return false;
      if (JUNK.test(r.name)) return false;
      if (r.marketCap < 1.2e9) return false;
      if (r.symbol.length > 5 && !r.symbol.includes("-")) return false;
      return true;
    })
    .sort((a, b) => b.marketCap - a.marketCap);

  const seen = new Set();
  const items = [];

  const push = (symbol, name, category, rank) => {
    if (seen.has(symbol)) return;
    seen.add(symbol);
    items.push({ symbol, name, category, rank });
  };

  const MEGA_FIRST = [
    ["AAPL", "Apple", "Mega Cap"],
    ["MSFT", "Microsoft", "Mega Cap"],
    ["NVDA", "NVIDIA", "Mega Cap"],
    ["GOOGL", "Alphabet", "Mega Cap"],
    ["AMZN", "Amazon", "Mega Cap"],
    ["META", "Meta Platforms", "Mega Cap"],
    ["TSLA", "Tesla", "Mega Cap"],
    ["BRK-B", "Berkshire Hathaway", "Mega Cap"],
    ["AVGO", "Broadcom", "Mega Cap"],
    ["LLY", "Eli Lilly", "Mega Cap"],
    ["JPM", "JPMorgan Chase", "Mega Cap"],
    ["V", "Visa", "Mega Cap"],
    ["UNH", "UnitedHealth", "Mega Cap"],
    ["WMT", "Walmart", "Mega Cap"],
    ["XOM", "Exxon Mobil", "Mega Cap"],
  ];
  MEGA_FIRST.forEach(([s, n, c], i) => push(s, n, c, i + 1));
  SOCIAL.forEach(([s, n, c], i) => push(s, n, c, MEGA_FIRST.length + i + 1));

  let rank = MEGA_FIRST.length + SOCIAL.length + 1;
  for (const r of rows) {
    if (items.length >= 1220) break;
    push(r.symbol, cleanName(r.name), mapIndustry(r.symbol, r.industry), rank++);
  }

  ETFS.forEach(([s, n, c]) => push(s, n, c, rank++));
  INDICES.forEach(([s, n, c]) => push(s, n, c, rank++));
  COMMODITIES.forEach(([s, n, c]) => push(s, n, c, rank++));
  INTERNATIONAL.forEach(([s, n, c]) => push(s, n, c, rank++));
  CRYPTO.forEach(([s, n], i) => push(s, n, "Crypto", 200 + i));

  items.sort((a, b) => a.rank - b.rank || a.symbol.localeCompare(b.symbol));

  const out = `/** Generated significance-ranked universe. Do not edit by hand. */
export const CATALOG_UNIVERSE = ${JSON.stringify(items)} as Array<{
  symbol: string;
  name: string;
  category: string;
  rank: number;
}>;
`;

  fs.writeFileSync(path.join(root, "src", "lib", "catalog-universe.ts"), out);
  console.log(`Wrote ${items.length} symbols`);
}

main();
