import { NextRequest, NextResponse } from "next/server";
const API_BASE = (process.env.API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
const COOKIE = "kpfj_admin_session";
export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "Authentication required." }, { status: 401 });
  const input = await request.json().catch(() => null);
  if (!input || typeof input.currentPassword !== "string" || typeof input.newPassword !== "string") return NextResponse.json({ message: "Password details required." }, { status: 400 });
  try {
    const upstream = await fetch(`${API_BASE}/admin/auth/change-password`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(input), cache: "no-store",
    });
    const data = await upstream.json().catch(() => ({}));
    const response = NextResponse.json(data, { status: upstream.status });
    if (upstream.ok) response.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/admin", maxAge: 0 });
    return response;
  } catch { return NextResponse.json({ message: "Authentication service unavailable." }, { status: 503 }); }
}
