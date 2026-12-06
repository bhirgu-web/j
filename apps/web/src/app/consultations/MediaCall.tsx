"use client";
import {useState} from "react";
import dynamic from "next/dynamic";
const HMSPrebuilt=dynamic(()=>import("@100mslive/roomkit-react").then(m=>m.HMSPrebuilt),{ssr:false});
type Props={bookingId:string;mode:"video"|"audio"|"chat";userName:string;userId:string};
type TokenResponse={provider:string;sessionId:string;roomId:string;roomName:string;mode:"video"|"audio";authToken:string;expiresAt:string};
export default function CustomerMediaCall({bookingId,mode,userName,userId}:Props){
 const [call,setCall]=useState<TokenResponse|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 if(mode==="chat")return null;
 async function join(){setBusy(true);setError("");try{const r=await fetch("/api/customer/consultations/bookings/"+encodeURIComponent(bookingId)+"/join-token",{method:"POST",cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.message??"Video/audio call अभी उपलब्ध नहीं है।");if(!d.authToken)throw new Error("Secure call token नहीं मिला।");setCall(d as TokenResponse);}catch(e){setError(e instanceof Error?e.message:"Call शुरू नहीं हो सका।");}finally{setBusy(false);}}
 return <section style={{marginTop:14,padding:14,border:"1px solid #e2d4bd",borderRadius:12,background:"#fffdf8"}}>
  <strong>{mode==="audio"?"Audio consultation":"Video consultation"}</strong>
  {!call?<><p style={{fontSize:13,color:"#756b61"}}>Secure 100ms room. केवल इस booking के customer और assigned Pandit को join-token मिलेगा।</p>{error&&<p role="alert" style={{color:"#a32920"}}>{error}</p>}<button disabled={busy} onClick={()=>void join()}>{busy?"Secure connection तैयार हो रहा है…":"Call में शामिल हों"}</button></>:<><p style={{fontSize:12,color:"#756b61"}}>Call token expiry: {new Date(call.expiresAt).toLocaleTimeString("hi-IN")}. यदि connection शुरू न हो तो page refresh करके दोबारा join करें।</p><div style={{height:"min(72vh,680px)",minHeight:420,borderRadius:10,overflow:"hidden"}}><HMSPrebuilt authToken={call.authToken} options={{userName,userId}} /></div><p style={{fontSize:12,color:"#756b61"}}>Call controls 100ms RoomKit में उपलब्ध हैं। Browser tab बंद करने या leave करने से wallet session स्वतः settle/close होने की गारंटी नहीं है।</p></>}
 </section>;
}
