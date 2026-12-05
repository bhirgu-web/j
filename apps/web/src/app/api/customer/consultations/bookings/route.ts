import { NextRequest, NextResponse } from "next/server";
import { customerOriginDenied, isSameOriginMutation } from "../../../../../lib/customer-request-security";

const apiBase = () => (process.env.API_INTERNAL_BASE_URL || process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

async function proxy(request:NextRequest) {
  if(request.method!=="GET"&&!isSameOriginMutation(request)) return customerOriginDenied();
  const token=request.cookies.get("kfj_customer_session")?.value;
  if(!token) return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
  const headers:Record<string,string>={authorization:`Bearer ${token}`};
  let body:string|undefined;
  if(request.method!=="GET"){
    headers["content-type"]="application/json";
    const parsed=await request.json().catch(()=>null);
    body=JSON.stringify(parsed);
  }
  try{
    const response=await fetch(`${apiBase()}/customer/consultations/bookings`,{method:request.method,headers,body,cache:"no-store"});
    const data=await response.json().catch(()=>({message:"Consultation booking अनुरोध पूरा नहीं हुआ।"}));
    return NextResponse.json(data,{status:response.status,headers:{"Cache-Control":"no-store"}});
  }catch{
    return NextResponse.json({message:"Consultation सेवा से संपर्क नहीं हो पाया।"},{status:503});
  }
}
export const GET=proxy;
export const POST=proxy;
