import { NextRequest,NextResponse } from "next/server";
import { customerOriginDenied,isSameOriginMutation } from "../../../../../../../lib/customer-request-security";
type Context={params:Promise<{bookingId:string}>};
const apiBase=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
export async function POST(request:NextRequest,context:Context){
 const {bookingId}=await context.params;
 if(!/^[0-9a-f-]{36}$/i.test(bookingId))return NextResponse.json({message:"Invalid booking ID."},{status:400});
 const token=request.cookies.get("kfj_customer_session")?.value;
 if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 if(!isSameOriginMutation(request))return customerOriginDenied();
 try{
  const upstream=await fetch(apiBase()+"/customer/consultations/bookings/"+encodeURIComponent(bookingId)+"/join-token",{method:"POST",headers:{authorization:"Bearer "+token},cache:"no-store"});
  const payload=await upstream.json().catch(()=>({message:"Media service response invalid."}));
  return NextResponse.json(payload,{status:upstream.status,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({message:"Media service उपलब्ध नहीं है।"},{status:503});}
}
