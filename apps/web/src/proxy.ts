import { NextRequest, NextResponse } from "next/server";

const normalizeHost=(value:string|undefined)=>value?.split(",")[0]?.trim().toLowerCase().split(":")[0]??"";
function portalForHost(host:string){
 const domain=normalizeHost(process.env.APP_DOMAIN);
 const admin=normalizeHost(process.env.ADMIN_HOST)||(domain?`admin.${domain}`:"");
 const superadmin=normalizeHost(process.env.SUPERADMIN_HOST)||(domain?`superadmin.${domain}`:"");
 const pandit=normalizeHost(process.env.PANDIT_HOST)||(domain?`pandit.${domain}`:"");
 if(admin&&host===admin)return "admin";
 if(superadmin&&host===superadmin)return "superadmin";
 if(pandit&&host===pandit)return "pandit";
 return null;
}
export function proxy(request:NextRequest){
 const host=normalizeHost(request.headers.get("host")??request.nextUrl.hostname);
 const path=request.nextUrl.pathname;
 const local=process.env.NODE_ENV!=="production"&&(host==="localhost"||host==="127.0.0.1");
 if(local)return NextResponse.next();
 const portal=portalForHost(host);
 if(portal){
  const blocked=portal==="admin"?["/superadmin","/pandit","/api/superadmin"]:portal==="superadmin"?["/admin","/pandit","/api/admin"]:["/admin","/superadmin","/api/admin","/api/superadmin"];
  if(blocked.some(prefix=>path===prefix||path.startsWith(prefix+"/")))return new NextResponse("Not Found",{status:404});
  if(portal==="admin"&&!(path==="/admin"||path.startsWith("/admin/")||path.startsWith("/api/admin/"))){
   const url=request.nextUrl.clone();url.pathname=path==="/" ? "/admin" : `/admin${path}`;return NextResponse.rewrite(url);
  }
  if(portal==="superadmin"&&!(path==="/superadmin"||path.startsWith("/superadmin/")||path.startsWith("/api/superadmin/"))){
   const url=request.nextUrl.clone();url.pathname=path==="/" ? "/superadmin" : `/superadmin${path}`;return NextResponse.rewrite(url);
  }
  if(portal==="pandit"&&!(path==="/pandit"||path.startsWith("/pandit/"))){
   const url=request.nextUrl.clone();url.pathname=path==="/" ? "/pandit" : `/pandit${path}`;return NextResponse.rewrite(url);
  }
  return NextResponse.next();
 }
 const protectedPrefixes=["/admin","/superadmin","/pandit","/api/admin","/api/superadmin"];
 if(protectedPrefixes.some(prefix=>path===prefix||path.startsWith(prefix+"/")))return new NextResponse("Not Found",{status:404});
 return NextResponse.next();
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"]};
