import {NextRequest,NextResponse} from "next/server";
const COOKIE="kpfj_admin_session",API_BASE=(process.env.API_INTERNAL_BASE_URL??process.env.NEXT_PUBLIC_API_BASE_URL??"http://localhost:4000/api/v1").replace(/\/$/,"");
type Ctx={params:Promise<{path:string[]}>};
async function handler(req:NextRequest,ctx:Ctx){
 const {path}=await ctx.params;const endpoint=path.join("/");
 if(!endpoint||endpoint.includes(".."))return NextResponse.json({message:"Invalid API path."},{status:400});
 const mutation=!["GET","HEAD","OPTIONS"].includes(req.method);if(mutation){const origin=req.headers.get("origin");let sameOrigin=false;try{sameOrigin=!!origin&&origin!=="null"&&new URL(origin).origin===req.nextUrl.origin;}catch{sameOrigin=false;}if(!sameOrigin||req.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({message:"यह अनुरोध सुरक्षित स्रोत से नहीं आया है। पेज रीफ़्रेश करके पुनः प्रयास करें।"},{status:403,headers:{"Cache-Control":"no-store"}});}
 const isLogin=endpoint==="auth/login"&&req.method==="POST";const token=req.cookies.get(COOKIE)?.value;
 if(!isLogin&&!token)return NextResponse.json({message:"Please sign in."},{status:401});
 let upstreamPath=(endpoint==="logout"?"admin/auth/logout":"admin/"+endpoint)+req.nextUrl.search;
 
 const headers=new Headers({Accept:"application/json"});
 if(req.method!=="GET"&&req.method!=="HEAD")headers.set("Content-Type",req.headers.get("content-type")??"application/json");
 if(token&&!isLogin)headers.set("Authorization","Bearer "+token);
 const raw=req.method==="GET"||req.method==="HEAD"?undefined:await req.text();
 let upstream:Response;try{upstream=await fetch(API_BASE+"/"+upstreamPath,{method:req.method,headers,body:raw,cache:"no-store"});}catch{return NextResponse.json({message:"Portal API unavailable."},{status:502});}
 const ct=upstream.headers.get("content-type")??"application/json";
 if(isLogin&&upstream.ok){try{const payload=await upstream.text();const data=JSON.parse(payload) as {accessToken?:string};if(!data.accessToken)return NextResponse.json({message:"Invalid authentication response."},{status:502});const safe={...data};delete safe.accessToken;const out=NextResponse.json(safe,{status:upstream.status});out.cookies.set(COOKIE,data.accessToken,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:28800});return out;}catch{return NextResponse.json({message:"Invalid authentication response."},{status:502});}}
 const responseHeaders=new Headers({"Content-Type":ct,"Cache-Control":"no-store"});
 const disposition=upstream.headers.get("content-disposition");if(disposition)responseHeaders.set("Content-Disposition",disposition);
 const contentLength=upstream.headers.get("content-length");if(contentLength)responseHeaders.set("Content-Length",contentLength);
 const out=new NextResponse(upstream.body,{status:upstream.status,headers:responseHeaders});
 if((endpoint==="logout"||endpoint==="auth/change-password")&&upstream.ok)out.cookies.set(COOKIE,"",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/admin",maxAge:0});
 return out;
}
export const GET=handler,POST=handler,PATCH=handler,PUT=handler,DELETE=handler;