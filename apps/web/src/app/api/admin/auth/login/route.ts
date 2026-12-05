import { NextRequest, NextResponse } from "next/server";

const API_BASE = (process.env.API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
const COOKIE = "kpfj_admin_session";

export async function POST(request: NextRequest) {
  const input = await request.json().catch(() => null);
  if (!input || typeof input.username !== "string" || typeof input.password !== "string") {
    return NextResponse.json({ message: "Username और password आवश्यक हैं।" }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${API_BASE}/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return NextResponse.json(data, { status: upstream.status });
    if (typeof data.accessToken !== "string") return NextResponse.json({ message: "Authentication response invalid." }, { status: 502 });
    const response = NextResponse.json({ user: data.user, mustChangePassword: data.mustChangePassword });
    response.cookies.set(COOKIE, data.accessToken, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "strict", path: "/api/admin", maxAge: 8 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ message: "Authentication service unavailable." }, { status: 503 });
  }
}
