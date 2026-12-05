import { NextRequest, NextResponse } from "next/server";
const API_BASE=(process.env.API_BASE_URL??"http://localhost:4000/api/v1").replace(/\/$/,"");
const COOKIE="kpfj_admin_session";
export async function GET(request:NextRequest){
 const token=request.cookies.get(COOKIE)?.value;if(!token)return NextResponse.json({message:"Authentication required."},{status:401});
 try{const upstream=await fetch(`${API_BASE}/admin/website/features`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});const data=await upstream.json().catch(()=>({}));return NextResponse.json(data,{status:upstream.status});}
 catch{return NextResponse.json({message:"Feature settings unavailable."},{status:503});}
}
