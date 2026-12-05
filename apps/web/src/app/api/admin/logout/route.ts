import { NextResponse } from "next/server";
export async function POST() {
  const response=NextResponse.json({success:true});
  response.cookies.set("kpfj_admin_session","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:0});
  return response;
}
