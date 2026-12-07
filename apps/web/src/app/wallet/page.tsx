"use client";
import "./wallet.css";
import Script from "next/script";
import { useCallback,useEffect,useState } from "react";
import { useRouter } from "next/navigation";

type Wallet={balancePaise:number;balanceRupees:number;currency:"INR"};
type Package={id:string;code:string;display_name:string;description?:string|null;amountPaise:number;amountRupees:number;currency:"INR"};
type Transaction={id:string;direction:"credit"|"debit";reason:string;amountPaise:number;amountRupees:number;balanceAfterPaise:number;balanceAfterRupees:number;createdAt:string};
type TopupOrder={id:string;orderNumber:string;amountPaise:number;amountRupees:number;status:string;createdAt:string;paidAt:string|null};
type CashfreeInstance={checkout:(options:{paymentSessionId:string;redirectTarget:"_self"})=>Promise<unknown>};
declare global{interface Window{Cashfree?:(options:{mode:"sandbox"|"production"})=>CashfreeInstance}}
const money=(value:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(value);
const reasonLabel:Record<string,string>={recharge:"Wallet recharge",consultation_minute:"Consultation debit",consultation_fixed:"Fixed consultation",refund:"Refund",admin_adjustment:"Admin adjustment",reversal:"Reversal"};

export default function WalletPage(){
 const router=useRouter();
 const [wallet,setWallet]=useState<Wallet|null>(null);
 const [packages,setPackages]=useState<Package[]>([]);
 const [transactions,setTransactions]=useState<Transaction[]>([]);
 const [orders,setOrders]=useState<TopupOrder[]>([]);
 const [busy,setBusy]=useState(true);
 const [active,setActive]=useState("");
 const [lastOrderId,setLastOrderId]=useState("");
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [sdkReady,setSdkReady]=useState(false);

 const load=useCallback(async()=>{
  setError("");
  const [w,p,t,o]=await Promise.all([
   fetch("/api/customer/inr-wallet",{cache:"no-store"}),
   fetch("/api/customer/inr-wallet/packages",{cache:"no-store"}),
   fetch("/api/customer/inr-wallet/transactions",{cache:"no-store"}),
   fetch("/api/customer/inr-wallet/orders",{cache:"no-store"}),
  ]);
  if(w.status===401||p.status===401||t.status===401||o.status===401){router.replace("/login?next=/wallet");return;}
  const [wd,pd,td,od]=await Promise.all([w.json(),p.json(),t.json(),o.json()]);
  if(!w.ok||!p.ok||!t.ok||!o.ok)throw new Error(wd.message||pd.message||td.message||od.message||"INR Wallet डेटा लोड नहीं हुआ।");
  setWallet(wd);setPackages(pd);setTransactions(td);setOrders(od);
 },[router]);

 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"INR Wallet लोड नहीं हुआ।")).finally(()=>setBusy(false));},[load]);

 const reconcile=useCallback(async(orderId:string)=>{
  if(!orderId)return;
  setActive("reconcile");setError("");setMessage("");setLastOrderId(orderId);
  try{
   const response=await fetch("/api/customer/inr-wallet/orders/"+encodeURIComponent(orderId)+"/reconcile",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
   const data=await response.json();
   if(!response.ok)throw new Error(data.message||"भुगतान की पुष्टि अभी नहीं हो पाई।");
   if(data.status==="paid")setMessage("भुगतान सत्यापित है और INR Wallet में राशि जोड़ दी गई है।");
   else if(data.status==="failed")setMessage("भुगतान पूरा नहीं हुआ। आप उपलब्ध recharge package से नया प्रयास कर सकते हैं।");
   else setMessage("भुगतान की स्थिति अभी स्पष्ट नहीं है। दोबारा भुगतान न करें; बाद में फिर जाँचें।");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"भुगतान की जाँच विफल रही।");}
  finally{setActive("");}
 },[load]);

 useEffect(()=>{
  const orderId=new URLSearchParams(window.location.search).get("inr_order_id");
  if(orderId)void reconcile(orderId);
 },[reconcile]);

 async function buy(item:Package){
  setActive(item.id);setError("");setMessage("");
  let orderId="";
  try{
   const key=crypto.randomUUID();
   const created=await fetch("/api/customer/inr-wallet/orders",{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({packageId:item.id})});
   const order=await created.json();
   if(!created.ok)throw new Error(order.message||"Recharge order नहीं बन पाया।");
   orderId=order.id;setLastOrderId(orderId);
   const checkout=await fetch("/api/customer/inr-wallet/checkout",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({topupOrderId:orderId})});
   const session=await checkout.json();
   if(!checkout.ok)throw new Error(session.message||"Secure payment शुरू नहीं हो पाया।");
   if(session.alreadyPaid){setMessage("यह recharge पहले ही verified है।");await load();return;}
   if(!session.paymentSessionId)throw new Error("Payment session उपलब्ध नहीं है। भुगतान की स्थिति जाँचें।");
   if(!window.Cashfree)throw new Error("Secure payment window अभी लोड नहीं हुई। कृपया कुछ देर बाद जाँचें।");
   const cf=window.Cashfree({mode:session.environment==="production"?"production":"sandbox"});
   await cf.checkout({paymentSessionId:session.paymentSessionId,redirectTarget:"_self"});
  }catch(e){
   setError(e instanceof Error?e.message:"Recharge शुरू नहीं हो पाया।");
   if(orderId)setMessage("अगर payment window खुली थी या status uncertain है, दोबारा payment न करें। नीचे से payment status जाँचें।");
   await load().catch(()=>{});
  }finally{setActive("");}
 }

 return <main className="wallet-page">
  <Script src="https://sdk.cashfree.com/js/v3/cashfree.js" strategy="afterInteractive" onLoad={()=>setSdkReady(true)} onError={()=>setError("Secure payment SDK लोड नहीं हुई।")}/>
  <header className="wallet-header"><a href="/" className="wallet-brand"><span>ॐ</span><strong>कर्म फल ज्योतिष</strong></a><div><a href="/consultations">मेरे परामर्श</a><a href="/account">मेरा खाता</a><button onClick={()=>void load().catch(e=>setError(e.message))}>रिफ्रेश</button></div></header>
  <section className="wallet-hero"><p className="wallet-kicker">INR CONSULTATION WALLET</p><h1>आपका रुपये वाला वॉलेट</h1><p>परामर्श सेवाओं के लिए INR में balance recharge करें। सभी भुगतान और wallet transactions भारतीय रुपये में हैं।</p>
   <div className="wallet-balance"><span>उपलब्ध INR Balance</span><strong>{busy?"—":money(wallet?.balanceRupees??0)}</strong><small>सभी रकम रुपये में दिखाई जाती हैं। Ledger integer paise में सुरक्षित है।</small></div>
  </section>
  <section className="wallet-content">
   {error&&<p className="wallet-error" role="alert">{error}</p>}
   {message&&<p className="wallet-success" role="status">{message}</p>}
   <div className="wallet-section-title"><div><p className="wallet-kicker">ADD INR BALANCE</p><h2>Recharge पैकेज</h2></div><span>सभी कीमतें INR में</span></div>
   {busy?<p>Wallet जानकारी लोड हो रही है…</p>:packages.length===0?<p className="wallet-empty">अभी कोई recharge package उपलब्ध नहीं है। Admin द्वारा INR packages activate होने के बाद यहाँ दिखेंगे।</p>:<div className="wallet-packages">{packages.map(item=><article className="wallet-package" key={item.id}><span className="wallet-coin">₹</span><h3>{item.display_name}</h3><strong>Recharge amount</strong><p>{item.description||"INR consultation wallet recharge"}</p><div className="wallet-price">{money(item.amountRupees)}</div><button disabled={!!active||!sdkReady} onClick={()=>void buy(item)}>{active===item.id?"तैयार हो रहा है…":!sdkReady?"Secure payment लोड हो रहा है…":"Recharge करें"}</button></article>)}</div>}
   <div className="wallet-notice">Recharge राशि Cashfree की server-side capture verification के बाद ही wallet में credit होगी। Payment pending या uncertain हो तो दोबारा payment न करें; पहले status जाँचें।</div>
   {lastOrderId&&<div className="wallet-orders"><article><div><strong>Recharge status check</strong><span>{lastOrderId}</span><small>Pending या uncertain payment को verify करने के लिए उपयोग करें।</small></div><div className="wallet-order-status"><button disabled={!!active} onClick={()=>void reconcile(lastOrderId)}>{active==="reconcile"?"जाँच हो रही है…":"भुगतान जाँचें"}</button></div></article></div>}
   <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">RECHARGE HISTORY</p><h2>Recharge इतिहास</h2></div></div>
   {orders.length===0?<p className="wallet-empty">अभी कोई recharge order नहीं है।</p>:<div className="wallet-orders">{orders.map(o=><article key={o.id}><div><strong>{o.orderNumber}</strong><span>{money(o.amountRupees)} · {new Date(o.createdAt).toLocaleString("hi-IN")}</span><small>{o.status==="paid"?"Payment verified":o.status==="failed"?"Payment failed":o.status==="needs_reconciliation"?"Payment verification pending":"Payment pending"}</small></div><div className="wallet-order-status"><span data-status={o.status==="paid"?"paid":o.status==="failed"?"failed":"pending"}>{o.status==="paid"?"सफल":o.status==="failed"?"असफल":o.status==="needs_reconciliation"?"जाँच आवश्यक":"लंबित"}</span>{["pending","needs_reconciliation","refund_pending"].includes(o.status)&&<button disabled={!!active} onClick={()=>void reconcile(o.id)}>{active==="reconcile"&&lastOrderId===o.id?"जाँच हो रही है…":"भुगतान जाँचें"}</button>}</div></article>)}</div>}
   <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">LEDGER</p><h2>Wallet लेन-देन</h2></div></div>
   {transactions.length===0?<p className="wallet-empty">अभी कोई INR Wallet transaction नहीं है।</p>:<div className="wallet-orders">{transactions.map(t=><article key={t.id}><div><strong>{reasonLabel[t.reason]||t.reason}</strong><span>{new Date(t.createdAt).toLocaleString("hi-IN")}</span><small>Balance after transaction: {money(t.balanceAfterRupees)}</small></div><div className="wallet-order-status"><span data-status={t.direction==="credit"?"paid":"pending"}>{t.direction==="credit"?"+":"−"}{money(t.amountRupees)}</span></div></article>)}</div>}
  </section>
  <footer className="wallet-footer"><span>Karma Phal Jyotish · INR Wallet</span><span>सुरक्षित भुगतान · INR ledger</span></footer>
 </main>;
}
