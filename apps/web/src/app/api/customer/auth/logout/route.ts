import { NextRequest, NextResponse } from "next/server";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function POST(request: NextRequest) {
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (token) {
    await fetch(`${apiBase()}/customer/auth/logout`, { method: "POST", headers: { authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => undefined);
  }
  const response = NextResponse.json({ success: true });
  response.cookies.set("kfj_customer_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
