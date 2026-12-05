import { NextRequest, NextResponse } from "next/server";
const COOKIE="kpfj_admin_session";
const API_BASE=process.env.API_INTERNAL_BASE_URL??process.env.NEXT_PUBLIC_API_BASE_URL??"http://localhost:4000/api/v1";
type Context={params:Promise<{path:string[]}>};
async function allowed(token:string){const r=await fetch(API_BASE.replace(/\/$/,"")+"/admin/auth/me",{headers:{Authorization:"Bearer "+token},cache:"no-store"});if(!r.ok)return false;const me=await r.json() as {roles?:string[]};const roles=me.roles??[];return roles.some(x=>["admin","support","finance","reviewer"].includes(x))&&!roles.includes("super_admin");}
async function proxy(request:NextRequest,context:Context){
 const {path}=await context.params;const endpoint=path.join("/");
 if(!endpoint||endpoint.includes(".."))return NextResponse.json({message:"Invalid API path."},{status:400});
 if(endpoint==="logout"){const r=NextResponse.json({success:true});r.cookies.set(COOKIE,"",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:0});return r;}
 const login=endpoint==="auth/login"&&request.method==="POST";const token=request.cookies.get(COOKIE)?.value;
 if(!login&&!token)return NextResponse.json({message:"Please sign in."},{status:401});
 if(!login&&token){try{if(!(await allowed(token)))return NextResponse.json({message:"Admin portal access required."},{status:403});}catch{return NextResponse.json({message:"Session validation unavailable."},{status:502});}}
 const headers=new Headers({Accept:"application/json"});if(request.method!=="GET"&&request.method!=="HEAD")headers.set("Content-Type",request.headers.get("content-type")??"application/json");if(token&&!login)headers.set("Authorization","Bearer "+token);
 const body=request.method==="GET"||request.method==="HEAD"?undefined:await request.text();let upstream:Response;
 try{upstream=await fetch(API_BASE.replace(/\/$/,"")+"/admin/"+endpoint,{method:request.method,headers,body,cache:"no-store"});}catch{return NextResponse.json({message:"Admin API is temporarily unavailable."},{status:502});}
 const payload=await upstream.text();
 if(login&&upstream.ok){try{const data=JSON.parse(payload) as {accessToken?:string;user?:{roles?:string[]}};const roles=data.user?.roles??[];if(!data.accessToken)return NextResponse.json({message:"Invalid authentication response."},{status:502});if(!roles.some(x=>["admin","support","finance","reviewer"].includes(x))||roles.includes("super_admin"))return NextResponse.json({message:"इस अकाउंट को Admin portal की अनुमति नहीं है।"},{status:403});const safe={...data};delete safe.accessToken;const r=NextResponse.json(safe,{status:upstream.status,headers:{"Cache-Control":"no-store"}});r.cookies.set(COOKIE,data.accessToken,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:8*60*60});return r;}catch{return NextResponse.json({message:"Invalid authentication response."},{status:502});}}
 const response=new NextResponse(payload,{status:upstream.status,headers:{"Content-Type":upstream.headers.get("content-type")??"application/json","Cache-Control":"no-store"}});
 if(endpoint==="auth/change-password"&&upstream.ok)response.cookies.set(COOKIE,"",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:0});
 return response;
}
export const GET=proxy;export const POST=proxy;export const PATCH=proxy;export const PUT=proxy;export const DELETE=proxy;
