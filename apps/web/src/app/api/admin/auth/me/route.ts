import { NextRequest, NextResponse } from "next/server";
const API_BASE = (process.env.API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
const COOKIE = "kpfj_admin_session";
export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  try {
    const upstream = await fetch(`${API_BASE}/admin/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const data = await upstream.json().catch(() => ({}));
    const response = NextResponse.json(data, { status: upstream.status });
    if (upstream.status === 401) response.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/admin", maxAge: 0 });
    return response;
  } catch { return NextResponse.json({ message: "Authentication service unavailable." }, { status: 503 }); }
}
