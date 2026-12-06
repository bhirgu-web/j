import { NextRequest, NextResponse } from "next/server";

/**
 * Browser-only mutation guard for cookie-authenticated customer routes.
 * Require an exact same-origin Origin header; reject cross-site Fetch Metadata
 * even if a proxy or browser supplies an otherwise matching Origin.
 */
export function isSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;

  try {
    if (new URL(origin).origin !== request.nextUrl.origin) return false;
  } catch {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  return fetchSite !== "cross-site";
}

export function customerOriginDenied() {
  return NextResponse.json(
    { message: "यह अनुरोध सुरक्षित स्रोत से नहीं आया है। पेज रीफ़्रेश करके पुनः प्रयास करें।" },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}
