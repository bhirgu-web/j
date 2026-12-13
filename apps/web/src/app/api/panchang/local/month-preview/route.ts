import { NextRequest, NextResponse } from "next/server";

const API_BASE = (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

export async function GET(request: NextRequest) {
  const allowed = ["year", "month", "timeZone", "latitude", "longitude", "elevationMeters"];
  const params = new URLSearchParams();
  for (const key of allowed) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) params.set(key, value);
  }
  try {
    const upstream = await fetch(`${API_BASE}/panchang/local/month-preview?${params.toString()}`, { cache: "no-store" });
    const data = await upstream.json().catch(() => ({ message: "Monthly Panchang response पढ़ा नहीं जा सका।" }));
    return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Monthly Panchang service अभी उपलब्ध नहीं है।" }, { status: 503 });
  }
}
