import { NextRequest, NextResponse } from "next/server";

const apiBase = () =>
  (process.env.API_INTERNAL_BASE_URL ||
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:4000/api/v1").replace(/\/$/, "");

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.toString();

  try {
    const response = await fetch(
      `${apiBase()}/locations/birth/search?${query}`,
      { cache: "no-store" },
    );
    const data = await response.json().catch(() => ({
      message: "जन्म स्थान खोजा नहीं जा सका।",
    }));

    return NextResponse.json(data, {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { message: "जन्म स्थान सेवा अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।" },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
