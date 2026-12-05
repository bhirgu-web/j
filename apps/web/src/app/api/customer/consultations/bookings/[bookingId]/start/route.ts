import { NextRequest,NextResponse } from "next/server";
import { customerOriginDenied,isSameOriginMutation } from "../../../../../../../lib/customer-request-security";
const apiBase=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
type Context={params:Promise<{bookingId:string}>};
export async function POST(request:NextRequest,context:Context){
 if(!isSameOriginMutation(request))return customerOriginDenied();
 const token=request.cookies.get("kfj_customer_session")?.value;
 if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 const {bookingId}=await context.params;
 if(!/^[0-9a-f-]{36}$/i.test(bookingId))return NextResponse.json({message:"Invalid booking ID."},{status:400});
 try{
  const upstream=await fetch(`${apiBase()}/customer/consultations/bookings/${encodeURIComponent(bookingId)}/start`,{method:"POST",headers:{authorization:`Bearer ${token}`},cache:"no-store"});
  const data=await upstream.json().catch(()=>({message:"Session start अनुरोध पूरा नहीं हुआ।"}));
  return NextResponse.json(data,{status:upstream.status,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({message:"Consultation सेवा से संपर्क नहीं हो पाया।"},{status:503});}
}
