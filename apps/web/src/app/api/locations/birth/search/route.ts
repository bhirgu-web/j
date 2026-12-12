import { NextRequest, NextResponse } from "next/server";

const API_BASE = (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q") || "";
  if (q.trim().length < 2 || q.length > 100) {
    return NextResponse.json({ message: "कम-से-कम 2 अक्षरों का स्थान लिखें।", results: [] }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${API_BASE}/locations/birth/search?q=${encodeURIComponent(q)}&limit=10`, { cache: "no-store" });
    const data = await upstream.json().catch(() => ({ message: "स्थान खोज उपलब्ध नहीं है।", results: [] }));
    return NextResponse.json(data, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "स्थान सेवा अभी उपलब्ध नहीं है।", results: [] }, { status: 503 });
  }
}
