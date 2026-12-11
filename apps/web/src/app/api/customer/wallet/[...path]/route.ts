import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
type Context = { params: Promise<{ path: string[] }> };
async function proxy(request: NextRequest, context: Context) {
  const segments = (await context.params).path;
  const allowed = new Set(["packages", "orders", "checkout", "transactions"]);
  if (!segments.length || !allowed.has(segments[0])) return NextResponse.json({ message: "यह wallet endpoint उपलब्ध नहीं है।" }, { status: 404 });
  if (request.method !== "GET" && !isSameOriginMutation(request)) return customerOriginDenied();
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  const suffix = segments.map((part) => encodeURIComponent(part)).join("/");
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  let body: string | undefined;
  if (request.method !== "GET") {
    headers["content-type"] = "application/json";
    const idempotencyKey = request.headers.get("idempotency-key");
    if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
    const parsed = await request.json().catch(() => null);
    body = JSON.stringify(parsed);
  }
  try {
    const response = await fetch(`${apiBase()}/customer/wallet/${suffix}`, { method: request.method, headers, body, cache: "no-store" });
    const data = await response.json().catch(() => ({ message: "Wallet अनुरोध पूरा नहीं हुआ।" }));
    return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Wallet सेवा से संपर्क नहीं हो पाया।" }, { status: 503 });
  }
}
export const GET = proxy;
export const POST = proxy;
