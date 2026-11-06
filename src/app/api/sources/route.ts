import { NextRequest } from "next/server";
import { listSourceCatalog } from "@/lib/market";
import { cacheJson, tooMany } from "@/lib/api";

export async function GET(request: NextRequest) {
  const limited = tooMany(request, "sources", 30);
  if (limited) return limited;
  return cacheJson({ sources: listSourceCatalog() }, 120);
}
