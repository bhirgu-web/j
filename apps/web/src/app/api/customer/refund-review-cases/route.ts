import {NextRequest,NextResponse} from "next/server";
import {customerOriginDenied,isSameOriginMutation} from "../../../../../lib/customer-request-security";
const base=()=> (process.env.API_INTERNAL_BASE_URL||process.env.API_BASE_URL||process.env.NEXT_PUBLIC_API_BASE_URL||"http://localhost:4000/api/v1").replace(/\/$/,"");
async function proxy(req:NextRequest,kind:"cases"|"sources"){
 const token=req.cookies.get("kfj_customer_session")?.value;if(!token)return NextResponse.json({message:"कृपया पहले लॉगिन करें।"},{status:401});
 if(req.method!=="GET"&&!isSameOriginMutation(req))return customerOriginDenied();
 const body=req.method==="POST"?await req.json().catch(()=>({})):undefined;
 try{const r=await fetch(base()+"/customer/refund-review-cases"+(kind==="sources"?"/sources":""),{method:req.method,headers:{authorization:"Bearer "+token,...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});const d=await r.json().catch(()=>({message:"Refund claims service unavailable."}));return NextResponse.json(d,{status:r.status,headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Refund claims service unavailable."},{status:503});}
}
export async function GET(req:NextRequest){return proxy(req,"cases");}
export async function POST(req:NextRequest){return proxy(req,"cases");}