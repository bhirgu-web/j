import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const body = await request.json().catch(() => null);
  if (!body || typeof body.phoneNumber !== "string" || typeof body.otp !== "string") return NextResponse.json({ message: "मोबाइल नंबर और OTP दर्ज करें।" }, { status: 400 });
  try {
    const response = await fetch(`${apiBase()}/customer/auth/verify-otp`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
    });
    const data = await response.json().catch(() => ({ message: "OTP सत्यापन नहीं हो पाया।" }));
    if (!response.ok || typeof data.accessToken !== "string") return NextResponse.json(data, { status: response.status || 502, headers: { "Cache-Control": "no-store" } });
    const result = NextResponse.json({ success: true, user: data.user }, { headers: { "Cache-Control": "no-store" } });
    result.cookies.set("kfj_customer_session", data.accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/", maxAge: Math.max(60, Math.floor((new Date(data.expiresAt).getTime() - Date.now()) / 1000)),
    });
    return result;
  } catch {
    return NextResponse.json({ message: "सर्वर से संपर्क नहीं हो पाया। कृपया बाद में प्रयास करें।" }, { status: 503 });
  }
}
