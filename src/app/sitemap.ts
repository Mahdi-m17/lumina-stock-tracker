import type { MetadataRoute } from "next";

const BASE_URL = "https://lumina-stock-tracker.netlify.app";

const POPULAR_TICKERS = [
  "AAPL",
  "NVDA",
  "MSFT",
  "GOOGL",
  "AMZN",
  "TSLA",
  "META",
  "SPY",
  "QQQ",
  "BTC-USD",
  "ETH-USD",
  "JNJ",
  "V",
  "JPM",
  "AMD",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/markets`,
      lastModified: now,
      changeFrequency: "always",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/insights`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/portfolio`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/alerts`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  const stockRoutes: MetadataRoute.Sitemap = POPULAR_TICKERS.map((symbol) => ({
    url: `${BASE_URL}/stock/${symbol}`,
    lastModified: now,
    changeFrequency: "always",
    priority: 0.8,
  }));

  return [...staticRoutes, ...stockRoutes];
}
