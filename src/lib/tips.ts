export type StudioTip = {
  title: string;
  body: string;
  symbol?: string;
  href?: string;
  cta?: string;
};

export const STUDIO_TIPS: StudioTip[] = [
  {
    title: "Start with names you know",
    body: "Search Apple, Nike, or Bitcoin — then star a favorite so it follows you to the desk.",
    symbol: "AAPL",
  },
  {
    title: "Read the consensus",
    body: "We blend several feeds so one glitch does not set the last price you see.",
    symbol: "SPY",
  },
  {
    title: "Peek at the forecast",
    body: "Use the 7-day outlook, fan, and desk memo as a map — not a trade ticket.",
    symbol: "NVDA",
  },
  {
    title: "Email a status letter",
    body: "On a stock page, tap Email this status. The draft includes last, change, session range, and a link back to this site.",
    symbol: "MSFT",
  },
  {
    title: "Send a watchlist digest",
    body: "Your Profile can send a neat letter of every name you follow — with a link back to this desk.",
    href: "/profile",
    cta: "Open Profile →",
  },
  {
    title: "Notify on a daily move",
    body: "Tap Email me +3% so browser, in-app, and a mail draft fire when the session stretches.",
    symbol: "TSLA",
  },
  {
    title: "Jump with ⌘K",
    body: "Press Ctrl/Cmd+K to open any symbol, recent page, or tracking hub without hunting menus.",
    href: "/markets",
    cta: "Open Markets →",
  },
  {
    title: "Paper trade the move",
    body: "Connect Lumina Paper and buy or sell at the live quote with simulated cash.",
    symbol: "AMZN",
  },
  {
    title: "Compare two names",
    body: "On a stock page, overlay another ticker so you can read the session side by side.",
    symbol: "GOOGL",
  },
  {
    title: "Keep a desk note",
    body: "Notes stay in this browser so your thesis sits beside the chart and the status card.",
    symbol: "META",
  },
  {
    title: "News and volume alerts",
    body: "Watch a keyword or a volume spike, then choose browser, in-app, or an email draft.",
    symbol: "NFLX",
  },
  {
    title: "Favorites vs watchlist",
    body: "Star names you love. Track names you want move alerts on. Both live on your Profile.",
    href: "/profile",
    cta: "Open Profile →",
  },
  {
    title: "Read session status",
    body: "Chips say advancing, soft, or steady — the same language your status letters use.",
    symbol: "QQQ",
  },
  {
    title: "Light and dark studio",
    body: "Use the header toggle. Sage stone by day, lagoon night by night.",
    href: "/",
    cta: "Back to home →",
  },
  {
    title: "Crypto on the same desk",
    body: "Bitcoin and majors sit in the catalog beside stocks. Open a page and email the status the same way.",
    symbol: "BTC-USD",
  },
  {
    title: "Inbox keeps the draft",
    body: "Every email letter is also saved in Notifications, so you can reopen the mail draft later.",
    href: "/profile",
    cta: "Open inbox →",
  },
];
