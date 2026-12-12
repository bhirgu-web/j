import { NextRequest, NextResponse } from "next/server";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function GET(request: NextRequest) {
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "पंचांग देखने के लिए पहले ग्राहक लॉगिन करें।" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const query = request.nextUrl.searchParams.toString();
  const response = await fetch(`${apiBase()}/panchang/preview?${query}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({ message: "पंचांग preview उपलब्ध नहीं है।" }));
  return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
}
