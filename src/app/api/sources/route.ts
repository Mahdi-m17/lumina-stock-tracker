import { NextResponse } from "next/server";
import { listSourceCatalog } from "@/lib/market";

export async function GET() {
  return NextResponse.json({ sources: listSourceCatalog() });
}
