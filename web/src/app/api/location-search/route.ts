import { NextRequest, NextResponse } from "next/server";
import { searchLocations } from "../../../../../src/index.js";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";

  if (query.length < 2) {
    return NextResponse.json(
      { error: "Please enter at least 2 characters to search." },
      { status: 400 }
    );
  }

  try {
    const results = await searchLocations(query);
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "public, max-age=300" } }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach geocoding service.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
