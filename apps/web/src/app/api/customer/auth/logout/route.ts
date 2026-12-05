import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../../lib/customer-request-security";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return customerOriginDenied();
  const token = request.cookies.get("kfj_customer_session")?.value;
  let revoked = !token;
  if (token) {
    try {
      const upstream = await fetch(`${apiBase()}/customer/auth/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      revoked = upstream.ok || upstream.status === 401;
    } catch {
      revoked = false;
    }
  }
  const response = NextResponse.json(
    revoked
      ? { success: true, sessionRevoked: true }
      : { success: false, sessionRevoked: false, message: "इस डिवाइस से लॉगआउट कर दिया गया है, लेकिन सर्वर सेशन रद्द होने की पुष्टि नहीं हो सकी। कृपया दोबारा लॉगिन करने से पहले सहायता से संपर्क करें।" },
    { status: revoked ? 200 : 502, headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set("kfj_customer_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
