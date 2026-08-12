import { StockDetailPage } from "@/components/StockDetailPage";

type Props = {
  params: Promise<{ symbol: string }>;
};

export default async function Page({ params }: Props) {
  const { symbol } = await params;
  return <StockDetailPage symbol={decodeURIComponent(symbol)} />;
}
