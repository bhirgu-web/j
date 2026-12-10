import {NextRequest,NextResponse} from "next/server";
import {customerOriginDenied,isSameOriginMutation} from "../../../../../../../lib/customer-request-security";
const base=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
type Ctx={params:Promise<{bookingId:string}>};
export async function POST(req:NextRequest,ctx:Ctx){
 if(!isSameOriginMutation(req))return customerOriginDenied();
 const token=req.cookies.get("kfj_customer_session")?.value;if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 const {bookingId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(bookingId))return NextResponse.json({message:"Invalid booking ID."},{status:400});
 const body=await req.json().catch(()=>({}));
 try{const r=await fetch(base()+"/customer/consultations/bookings/"+encodeURIComponent(bookingId)+"/reschedule",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body),cache:"no-store"});const d=await r.json().catch(()=>({message:"Session end request failed."}));return NextResponse.json(d,{status:r.status,headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Consultation service unavailable."},{status:503});}
}