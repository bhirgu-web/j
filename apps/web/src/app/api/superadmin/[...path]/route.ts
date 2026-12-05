import { NextRequest, NextResponse } from "next/server";

const COOKIE = "kpfj_superadmin_session";
const COOKIE_MAX_AGE = 8 * 60 * 60;
const API_BASE = process.env.API_INTERNAL_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
type RouteContext = { params: Promise<{ path: string[] }> };

async function readMe(token: string) {
  const response = await fetch(`${API_BASE.replace(/\/$/, "")}/admin/auth/me`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) return null;
  return response.json() as Promise<{ roles?: string[] }>;
}

async function proxy(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  const endpoint = path.join("/");
  if (!endpoint || endpoint.includes("..")) return NextResponse.json({ message: "Invalid API path." }, { status: 400 });
  if (endpoint === "logout") {
    const response = NextResponse.json({ success: true });
    response.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/superadmin", maxAge: 0 });
    return response;
  }

  const isLogin = endpoint === "auth/login" && request.method === "POST";
  const token = request.cookies.get(COOKIE)?.value;
  if (!isLogin && !token) return NextResponse.json({ message: "Please sign in." }, { status: 401 });

  if (!isLogin && token) {
    try {
      const me = await readMe(token);
      const roles = me?.roles ?? [];
      if (!roles.includes("super_admin")) {
        return NextResponse.json({ message: "Super Admin portal access required." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ message: "Admin session validation failed." }, { status: 502 });
    }
  }

  const headers = new Headers({ Accept: "application/json" });
  if (request.method !== "GET" && request.method !== "HEAD") headers.set("Content-Type", request.headers.get("content-type") ?? "application/json");
  if (token && !isLogin) headers.set("Authorization", `Bearer ${token}`);
  const rawBody = request.method === "GET" || request.method === "HEAD" ? undefined : await request.text();

  let upstream: Response;
  try {
    upstream = await fetch(`${API_BASE.replace(/\/$/, "")}/admin/${endpoint}`, { method: request.method, headers, body: rawBody, cache: "no-store" });
  } catch {
    return NextResponse.json({ message: "Admin API is temporarily unavailable." }, { status: 502 });
  }

  const payload = await upstream.text();
  if (isLogin && upstream.ok) {
    try {
      const data = JSON.parse(payload) as { accessToken?: string; expiresAt?: string; user?: { roles?: string[] } };
      const roles = data.user?.roles ?? [];
      if (!data.accessToken) return NextResponse.json({ message: "Invalid authentication response." }, { status: 502 });
      if (!roles.includes("super_admin")) {
        return NextResponse.json({ message: "इस अकाउंट को Super Admin portal की अनुमति नहीं है।" }, { status: 403 });
      }
      const safePayload = { ...data };
      delete safePayload.accessToken;
      const response = NextResponse.json(safePayload, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
      response.cookies.set(COOKIE, data.accessToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/superadmin", maxAge: COOKIE_MAX_AGE });
      return response;
    } catch {
      return NextResponse.json({ message: "Invalid authentication response." }, { status: 502 });
    }
  }

  const response = new NextResponse(payload, { status: upstream.status, headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" } });
  if (endpoint === "auth/change-password" && upstream.ok) response.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/superadmin", maxAge: 0 });
  return response;
}
export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
