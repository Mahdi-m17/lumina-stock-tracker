import type { Metadata } from "next";
import { StockDetailPage } from "@/components/StockDetailPage";
import { SITE_NAME } from "@/lib/brand";

type Props = {
  params: Promise<{ symbol: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { symbol } = await params;
  const sym = decodeURIComponent(symbol).toUpperCase();
  const title = `${sym} Stock Price, Live Chart & AI Forecast — ${SITE_NAME}`;
  const description = `Live market quotes, real-time candlestick charts, LSTM-Transformer predictions, consensus ratings, and paper trading for ${sym} on ${SITE_NAME}.`;

  return {
    title,
    description,
    keywords: [sym, `${sym} stock`, "stock forecast", "technical analysis", "paper trading", "live quote"],
    openGraph: {
      title,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function Page({ params }: Props) {
  const { symbol } = await params;
  return <StockDetailPage symbol={decodeURIComponent(symbol)} />;
}
