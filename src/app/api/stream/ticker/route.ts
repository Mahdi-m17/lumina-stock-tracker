import { NextRequest } from "next/server";
import { aggregateQuote } from "@/lib/market";
import { isValidSymbol } from "@/lib/security";
import { describeUsSession } from "@/lib/session-clock";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const rawSymbol = searchParams.get("symbol") || "SPY";
  const symbol = rawSymbol.toUpperCase();

  if (!isValidSymbol(symbol)) {
    return new Response(JSON.stringify({ error: "Invalid symbol" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let active = true;

      const sendEvent = async () => {
        if (!active) return;
        try {
          const quote = await aggregateQuote(symbol);
          if (quote) {
            const payload = {
              ...quote,
              session: describeUsSession(),
              timestamp: new Date().toISOString(),
            };
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          }
        } catch {
          /* ignore ticker fetch errors */
        }
      };

      // Initial quote
      await sendEvent();

      // Periodic stream updates every 2 seconds
      const interval = setInterval(async () => {
        if (!active) {
          clearInterval(interval);
          return;
        }
        await sendEvent();
      }, 2000);

      // Heartbeat comment every 15s to keep connection alive
      const heartbeat = setInterval(() => {
        if (!active) {
          clearInterval(heartbeat);
          return;
        }
        try {
          controller.enqueue(encoder.encode(": keepalive\n\n"));
        } catch {
          active = false;
          clearInterval(interval);
          clearInterval(heartbeat);
        }
      }, 15000);

      request.signal.addEventListener("abort", () => {
        active = false;
        clearInterval(interval);
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          /* stream already closed */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
