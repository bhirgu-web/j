import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const body = await request.json().catch(() => null);
  if (!body || typeof body.phoneNumber !== "string") return NextResponse.json({ message: "मोबाइल नंबर दर्ज करें।" }, { status: 400 });
  try {
    const response = await fetch(`${apiBase()}/customer/auth/send-otp`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
    });
    const data = await response.json().catch(() => ({ message: "OTP सेवा उपलब्ध नहीं है।" }));
    return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "सर्वर से संपर्क नहीं हो पाया। कृपया बाद में प्रयास करें।" }, { status: 503 });
  }
}
