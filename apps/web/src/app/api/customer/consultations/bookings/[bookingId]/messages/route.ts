import { NextRequest,NextResponse } from "next/server";
import { customerOriginDenied,isSameOriginMutation } from "../../../../../../../lib/customer-request-security";
type Context={params:Promise<{bookingId:string}>};
const apiBase=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
async function handler(request:NextRequest,context:Context){
 const {bookingId}=await context.params;
 if(!/^[0-9a-f-]{36}$/i.test(bookingId))return NextResponse.json({message:"Invalid booking ID."},{status:400});
 const token=request.cookies.get("kfj_customer_session")?.value;
 if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 if(request.method==="POST"&&!isSameOriginMutation(request))return customerOriginDenied();
 let body:string|undefined;
 if(request.method==="POST"){const d=await request.json().catch(()=>({}));if(typeof d.text!=="string")return NextResponse.json({message:"Message required."},{status:400});body=JSON.stringify({text:d.text});}
 try{
  const upstream=await fetch(apiBase()+"/customer/consultations/bookings/"+encodeURIComponent(bookingId)+"/messages",{method:request.method,headers:{authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body,cache:"no-store"});
  const payload=await upstream.json().catch(()=>({message:"Chat service response invalid."}));
  return NextResponse.json(payload,{status:upstream.status,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({message:"Chat सेवा उपलब्ध नहीं है।"},{status:503});}
}
export const GET=handler,POST=handler;
