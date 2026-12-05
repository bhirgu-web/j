import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: NextRequest, context: Context) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const response = await fetch(`${apiBase()}/customer/auth/addresses/${encodeURIComponent(id)}`, { method: "PATCH", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const data = await response.json().catch(() => ({ message: "पता अपडेट नहीं हुआ।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
export async function DELETE(request: NextRequest, context: Context) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  const { id } = await context.params;
  const response = await fetch(`${apiBase()}/customer/auth/addresses/${encodeURIComponent(id)}`, { method: "DELETE", headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  const data = await response.json().catch(() => ({ message: "पता हटाया नहीं गया।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
