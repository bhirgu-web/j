import { NextRequest, NextResponse } from "next/server";
const API_BASE=(process.env.API_BASE_URL??"http://localhost:4000/api/v1").replace(/\/$/,"");
const COOKIE="kpfj_admin_session";
export async function GET(request:NextRequest,context:{params:Promise<{id:string}>}){
 const token=request.cookies.get(COOKIE)?.value;if(!token)return NextResponse.json({message:"Authentication required."},{status:401});
 const {id}=await context.params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({message:"Invalid page id."},{status:400});
 try{const upstream=await fetch(`${API_BASE}/admin/website/pages/${id}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});const data=await upstream.json().catch(()=>({}));return NextResponse.json(data,{status:upstream.status});}
 catch{return NextResponse.json({message:"CMS service unavailable."},{status:503});}
}
export async function PATCH(request:NextRequest,context:{params:Promise<{id:string}>}){
 const token=request.cookies.get(COOKIE)?.value;if(!token)return NextResponse.json({message:"Authentication required."},{status:401});
 const {id}=await context.params;if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({message:"Invalid page id."},{status:400});
 const input=await request.json().catch(()=>null);
 try{const upstream=await fetch(`${API_BASE}/admin/website/pages/${id}`,{method:"PATCH",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(input),cache:"no-store"});const data=await upstream.json().catch(()=>({}));return NextResponse.json(data,{status:upstream.status});}
 catch{return NextResponse.json({message:"CMS service unavailable."},{status:503});}
}
