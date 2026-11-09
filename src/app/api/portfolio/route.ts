import { NextRequest, NextResponse } from "next/server";
import { jsonError, tooMany } from "@/lib/api";
import { sessionUser } from "@/lib/session";
import { loadPaperAccount } from "@/lib/user-store";
import { aggregateQuote } from "@/lib/market";
import { calculatePortfolioSummary } from "@/lib/portfolio-service";
import type { Quote } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "portfolio-get", 60);
  if (limited) return limited;

  const user = await sessionUser(request);
  if (!user) {
    return jsonError("Sign in to access synchronized portfolio.", 401);
  }

  const account = await loadPaperAccount(user.id);
  if (!account) {
    return jsonError("Portfolio account not found.", 404);
  }

  const quotes: Record<string, Quote> = {};
  await Promise.all(
    account.positions.map(async (pos) => {
      try {
        const q = await aggregateQuote(pos.symbol);
        if (q) quotes[pos.symbol] = q;
      } catch {
        /* ignore individual quote lookup error */
      }
    }),
  );

  const summary = calculatePortfolioSummary(account, quotes);

  return NextResponse.json(
    { account, summary, quotes },
    { headers: { "Cache-Control": "private, max-age=5, stale-while-revalidate=15" } },
  );
}
