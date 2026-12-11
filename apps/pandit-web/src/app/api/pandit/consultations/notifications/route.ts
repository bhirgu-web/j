import { NextRequest, NextResponse } from "next/server";

const COOKIE = "kpfj_pandit_session";
const apiBase = () =>
  (process.env.API_INTERNAL_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://localhost:4000/api/v1").replace(/\/$/, "");

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null" || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required" }, { status: 401 });
  try {
    const response = await fetch(apiBase() + "/pandit/consultations/notifications", {
      headers: { authorization: "Bearer " + token, accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({ message: "Notifications load नहीं हुईं।" }));
    return NextResponse.json(payload, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Pandit API unavailable" }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ message: "यह अनुरोध सुरक्षित स्रोत से नहीं आया है।" }, { status: 403 });
  }
  const token = request.cookies.get(COOKIE)?.value;
  if (!token) return NextResponse.json({ message: "Sign in required" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const id = typeof body.notificationId === "string" ? body.notificationId : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ message: "Invalid notification ID." }, { status: 400 });
  }
  try {
    const response = await fetch(apiBase() + "/pandit/consultations/notifications/" + encodeURIComponent(id) + "/read", {
      method: "POST",
      headers: { authorization: "Bearer " + token, accept: "application/json" },
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({ message: "Notification update नहीं हुई।" }));
    return NextResponse.json(payload, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Pandit API unavailable" }, { status: 502 });
  }
}
