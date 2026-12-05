import { NextRequest, NextResponse } from "next/server";
const API_BASE = (process.env.API_BASE_URL ?? "http://localhost:4000/api/v1").replace(/\/$/, "");
const COOKIE = "kpfj_admin_session";
export async function GET(request: NextRequest) {
  const token=request.cookies.get(COOKIE)?.value;
  if(!token)return NextResponse.json({message:"Authentication required."},{status:401});
  try {
    const upstream=await fetch(`${API_BASE}/admin/auth/users`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
    const data=await upstream.json().catch(()=>({}));
    const response=NextResponse.json(data,{status:upstream.status});
    if(upstream.status===401)response.cookies.delete(COOKIE);
    return response;
  } catch{return NextResponse.json({message:"Admin service unavailable."},{status:503});}
}
export async function POST(request: NextRequest) {
  const token=request.cookies.get(COOKIE)?.value;
  if(!token)return NextResponse.json({message:"Authentication required."},{status:401});
  const input=await request.json().catch(()=>null);
  try {
    const upstream=await fetch(`${API_BASE}/admin/auth/users`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(input),cache:"no-store"});
    const data=await upstream.json().catch(()=>({}));
    return NextResponse.json(data,{status:upstream.status});
  } catch{return NextResponse.json({message:"Admin service unavailable."},{status:503});}
}
