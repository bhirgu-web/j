import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
async function forward(request: NextRequest, method: "GET" | "POST") {
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  const body = method === "POST" ? await request.json().catch(() => null) : undefined;
  const response = await fetch(`${apiBase()}/customer/auth/addresses`, { method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store" });
  const data = await response.json().catch(() => ({ message: "पते लोड नहीं हो पाए।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
export async function GET(request: NextRequest) { return forward(request,"GET"); }
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return customerOriginDenied(); return forward(request,"POST"); }
