import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कुंडली बनाने के लिए पहले ग्राहक लॉगिन करें।" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const response = await fetch(`${apiBase()}/kundli/preview`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({ message: "कुंडली preview उपलब्ध नहीं है।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
