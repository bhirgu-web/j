import { NextResponse } from "next/server";
const API_BASE=(process.env.API_BASE_URL??"http://localhost:4000/api/v1").replace(/\/$/,"");
export async function GET(){
  try{
    const upstream=await fetch(`${API_BASE}/website/theme`,{cache:"no-store"});
    const data=await upstream.json().catch(()=>({}));
    return NextResponse.json(data,{status:upstream.status});
  }catch{return NextResponse.json({themeCode:"hybrid"},{status:200});}
}
