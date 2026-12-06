import { NextRequest,NextResponse } from "next/server";
import { customerOriginDenied,isSameOriginMutation } from "../../../../../lib/customer-request-security";
const apiBase=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
export async function GET(request:NextRequest){
 const token=request.cookies.get("kfj_customer_session")?.value;
 if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 try{const r=await fetch(apiBase()+"/customer/consultations/notifications",{headers:{authorization:"Bearer "+token},cache:"no-store"});const d=await r.json().catch(()=>({message:"Notifications लोड नहीं हुईं।"}));return NextResponse.json(d,{status:r.status,headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Notification सेवा उपलब्ध नहीं है।"},{status:503});}
}
export async function POST(request:NextRequest){
 if(!isSameOriginMutation(request))return customerOriginDenied();
 const token=request.cookies.get("kfj_customer_session")?.value;
 if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 const body=await request.json().catch(()=>({}));
 const id=typeof body.notificationId==="string"?body.notificationId:"";
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({message:"Invalid notification ID."},{status:400});
 try{const r=await fetch(apiBase()+"/customer/consultations/notifications/"+encodeURIComponent(id)+"/read",{method:"POST",headers:{authorization:"Bearer "+token},cache:"no-store"});const d=await r.json().catch(()=>({message:"Notification update नहीं हुई।"}));return NextResponse.json(d,{status:r.status,headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Notification सेवा उपलब्ध नहीं है।"},{status:503});}
}
