import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
async function forward(request: NextRequest, method: "GET" | "POST") {
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  if (method === "POST" && !isSameOriginMutation(request)) return customerOriginDenied();
  const body = method === "POST" ? await request.text() : undefined;
  const suffix = new URL(request.url).pathname.endsWith("/revoke") ? "/revoke" : "";
  const response = await fetch(`${apiBase()}/astrology/customer/consents${suffix}`, {
    method, headers: { authorization: `Bearer ${token}`, ...(method === "POST" ? { "content-type": "application/json" } : {}) },
    body, cache: "no-store",
  });
  const data = await response.json().catch(() => ({ message: "अनुमति जानकारी उपलब्ध नहीं है।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
export async function GET(request: NextRequest) { return forward(request, "GET"); }
export async function POST(request: NextRequest) { return forward(request, "POST"); }
