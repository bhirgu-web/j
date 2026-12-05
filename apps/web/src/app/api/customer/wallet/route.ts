import { NextRequest, NextResponse } from "next/server";
const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
export async function GET(request: NextRequest) {
  const token = request.cookies.get("kfj_customer_session")?.value;
  if (!token) return NextResponse.json({ message: "कृपया पहले लॉगिन करें।" }, { status: 401 });
  try {
    const response = await fetch(`${apiBase()}/customer/wallet`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    const data = await response.json().catch(() => ({ message: "Wallet लोड नहीं हुआ।" }));
    return NextResponse.json(data, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Wallet सेवा अभी उपलब्ध नहीं है।" }, { status: 503 });
  }
}
