"use client";
import "./wallet.css";
import Script from "next/script";
import { FormEvent,useCallback,useEffect,useState } from "react";
import { useRouter } from "next/navigation";

type Wallet={balancePaise:number;balanceRupees:number;currency:"INR"};
type Package={id:string;code:string;display_name:string;description?:string|null;amountPaise:number;amountRupees:number;currency:"INR"};
type Transaction={id:string;direction:"credit"|"debit";reason:string;amountPaise:number;amountRupees:number;balanceAfterPaise:number;balanceAfterRupees:number;createdAt:string};
type TopupOrder={id:string;orderNumber:string;amountPaise:number;amountRupees:number;status:string;createdAt:string;paidAt:string|null};
type CashfreeInstance={checkout:(options:{paymentSessionId:string;redirectTarget:"_self"})=>Promise<unknown>};
type RefundSources={capturedRecharges:{paymentId:string;paymentAttemptId:string;provider:string;providerOrderId:string;providerPaymentId:string;capturedAmountPaise:number;capturedAmountRupees:number;capturedAt:string}[];consultationDebits:{transactionId:string;amountPaise:number;amountRupees:number;reason:string;bookingId:string|null;createdAt:string}[]};
type RefundCase={id:string;status:string;requestedAmountRupees:number;approvedAmountRupees:number;reason:string;review_reason:string|null;created_at:string;execution_status:string|null;execution_provider:string|null};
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
 const [refundSources,setRefundSources]=useState<RefundSources>({capturedRecharges:[],consultationDebits:[]});
 const [refundCases,setRefundCases]=useState<RefundCase[]>([]);
 const [refundPayment,setRefundPayment]=useState("");
 const [refundAttempt,setRefundAttempt]=useState("");
 const [refundDebit,setRefundDebit]=useState("");
 const [refundAmount,setRefundAmount]=useState("");
 const [refundReason,setRefundReason]=useState("");
 const [refundEvidence,setRefundEvidence]=useState("");
 const [refundLinkage,setRefundLinkage]=useState("");
 const [refundBusy,setRefundBusy]=useState(false);
 const [refundMessage,setRefundMessage]=useState("");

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

 useEffect(()=>{
  let alive=true;
  Promise.all([
   fetch("/api/customer/refund-review-cases/sources",{cache:"no-store"}),
   fetch("/api/customer/refund-review-cases",{cache:"no-store"})
  ]).then(async([sourceResponse,casesResponse])=>{
   if(sourceResponse.status===401||casesResponse.status===401){router.replace("/login?next=/wallet");return;}
   const [sourceData,caseData]=await Promise.all([sourceResponse.json(),casesResponse.json()]);
   if(!sourceResponse.ok||!casesResponse.ok)throw new Error(sourceData.message||caseData.message||"Refund claim जानकारी लोड नहीं हुई।");
   if(alive){setRefundSources(sourceData);setRefundCases(caseData);}
  }).catch(e=>{if(alive)setError(e instanceof Error?e.message:"Refund claim जानकारी लोड नहीं हुई।");});
  return()=>{alive=false;};
 },[router]);

 async function submitExceptionalClaim(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setRefundBusy(true);setRefundMessage("");setError("");
  try{
   const payment=refundSources.capturedRecharges.find(x=>x.paymentId===refundPayment&&x.paymentAttemptId===refundAttempt);
   const debit=refundSources.consultationDebits.find(x=>x.transactionId===refundDebit);
   const amount=Number(refundAmount);
   if(!payment||!debit)throw new Error("Recharge और consultation debit दोनों चुनें।");
   if(!Number.isFinite(amount)||amount<=0||Math.round(amount*100)>debit.amountPaise)throw new Error("Claim amount consultation debit से अधिक नहीं हो सकती।");
   const response=await fetch("/api/customer/refund-review-cases",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
    paymentId:payment.paymentId,paymentAttemptId:payment.paymentAttemptId,consultationTransactionId:debit.transactionId,
    requestedAmountPaise:Math.round(amount*100),reason:refundReason,evidenceReference:refundEvidence,fundingLinkageEvidence:refundLinkage
   })});
   const data=await response.json();
   if(!response.ok)throw new Error(data.message||"Exceptional claim submit नहीं हुआ।");
   setRefundMessage("आपका exceptional claim जमा हो गया है। यह refund की गारंटी नहीं है; Super Admin case-by-case review करेगा।");
   setRefundPayment("");setRefundAttempt("");setRefundDebit("");setRefundAmount("");setRefundReason("");setRefundEvidence("");setRefundLinkage("");
   const refreshed=await fetch("/api/customer/refund-review-cases",{cache:"no-store"});
   if(refreshed.ok)setRefundCases(await refreshed.json());
  }catch(e){setError(e instanceof Error?e.message:"Claim submit नहीं हुआ।");}
  finally{setRefundBusy(false);}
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
   <section className="wallet-refund-claims">
    <div className="wallet-section-title"><div><p className="wallet-kicker">EXCEPTIONAL REVIEW</p><h2>परामर्श शुल्क पर विशेष दावा</h2></div></div>
    <p>परामर्श एक non-tangible सेवा है। उपयोग हो चुके consultation charges सामान्य refund नहीं हैं। केवल असाधारण परिस्थिति में Super Admin आपके evidence के आधार पर claim स्वीकार, आंशिक स्वीकार या अस्वीकार कर सकता है। Claim जमा करने से refund की गारंटी नहीं मिलती।</p>
    {refundMessage&&<p className="wallet-success" role="status">{refundMessage}</p>}
    <form onSubmit={submitExceptionalClaim}>
     <label>Original captured recharge
      <select required value={refundPayment+"|"+refundAttempt} onChange={e=>{const [p,a]=e.target.value.split("|");setRefundPayment(p);setRefundAttempt(a);}}>
       <option value="|">Recharge payment चुनें</option>
       {refundSources.capturedRecharges.map(p=><option key={p.paymentAttemptId} value={p.paymentId+"|"+p.paymentAttemptId}>{p.provider.toUpperCase()} · {money(p.capturedAmountRupees)} · {p.providerPaymentId}</option>)}
      </select>
     </label>
     <label>Consultation session (सभी debit का कुल)
      <select required value={refundDebit} onChange={e=>{const value=e.target.value;setRefundDebit(value);const d=refundSources.consultationDebits.find(x=>x.transactionId===value);setRefundAmount(d?(d.amountPaise/100).toFixed(2):"");}}>
       <option value="">Consultation debit चुनें</option>
       {refundSources.consultationDebits.map(d=><option key={d.transactionId} value={d.transactionId}>{money(d.amountRupees)} · Booking {d.bookingId} · {new Date(d.createdAt).toLocaleString("hi-IN")}</option>)}
      </select>
     </label>
     <label>Claim amount (₹)<input type="number" min="0.01" step="0.01" max={refundSources.consultationDebits.find(x=>x.transactionId===refundDebit)?.amountRupees??undefined} required value={refundAmount} onChange={e=>setRefundAmount(e.target.value)} /></label>
     <label>Claim का कारण<textarea minLength={10} maxLength={4000} required value={refundReason} onChange={e=>setRefundReason(e.target.value)} placeholder="कृपया consultation issue और परिस्थिति बताएं।" /></label>
     <label>Evidence reference<input required minLength={3} maxLength={1000} value={refundEvidence} onChange={e=>setRefundEvidence(e.target.value)} placeholder="Support ticket / complaint reference" /></label>
     <label>Recharge और consultation debit के बीच संबंध का विवरण<textarea required minLength={10} maxLength={2000} value={refundLinkage} onChange={e=>setRefundLinkage(e.target.value)} placeholder="इस recharge और consultation charge के संबंध में आपके पास क्या evidence है?" /></label>
     <button type="submit" disabled={refundBusy||!refundSources.capturedRecharges.length||!refundSources.consultationDebits.length}>{refundBusy?"जमा हो रहा है…":"Super Admin Review के लिए जमा करें"}</button>
    </form>
    <div className="wallet-orders"><h3>आपके exceptional claims</h3>
     {refundCases.length===0?<p className="wallet-empty">अभी कोई claim जमा नहीं हुआ है।</p>:refundCases.map(item=><article key={item.id}><div><strong>{money(item.requestedAmountRupees)} · {item.status.replaceAll("_"," ")}</strong><span>{new Date(item.created_at).toLocaleString("hi-IN")}</span>{item.review_reason&&<small>{item.review_reason}</small>}{item.execution_status&&<small>Gateway: {item.execution_provider?.toUpperCase()} · {item.execution_status==="processed"?"Provider reports processed":item.execution_status==="pending"?"Provider accepted; settlement pending":item.execution_status==="needs_reconciliation"?"Provider reconciliation required":item.execution_status}</small>}</div><div className="wallet-order-status"><span>{item.status==="approved"?"Approved":item.status==="partially_approved"?"Partially approved":item.status==="rejected"?"Rejected":item.status==="in_review"?"Under review":"Submitted"}</span></div></article>)}
    </div>
   </section>

   {lastOrderId&&<div className="wallet-orders"><article><div><strong>Recharge status check</strong><span>{lastOrderId}</span><small>Pending या uncertain payment को verify करने के लिए उपयोग करें।</small></div><div className="wallet-order-status"><button disabled={!!active} onClick={()=>void reconcile(lastOrderId)}>{active==="reconcile"?"जाँच हो रही है…":"भुगतान जाँचें"}</button></div></article></div>}
   <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">RECHARGE HISTORY</p><h2>Recharge इतिहास</h2></div></div>
   {orders.length===0?<p className="wallet-empty">अभी कोई recharge order नहीं है।</p>:<div className="wallet-orders">{orders.map(o=><article key={o.id}><div><strong>{o.orderNumber}</strong><span>{money(o.amountRupees)} · {new Date(o.createdAt).toLocaleString("hi-IN")}</span><small>{o.status==="paid"?"Payment verified":o.status==="failed"?"Payment failed":o.status==="needs_reconciliation"?"Payment verification pending":"Payment pending"}</small></div><div className="wallet-order-status"><span data-status={o.status==="paid"?"paid":o.status==="failed"?"failed":"pending"}>{o.status==="paid"?"सफल":o.status==="failed"?"असफल":o.status==="needs_reconciliation"?"जाँच आवश्यक":"लंबित"}</span>{["pending","needs_reconciliation","refund_pending"].includes(o.status)&&<button disabled={!!active} onClick={()=>void reconcile(o.id)}>{active==="reconcile"&&lastOrderId===o.id?"जाँच हो रही है…":"भुगतान जाँचें"}</button>}</div></article>)}</div>}
   <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">LEDGER</p><h2>Wallet लेन-देन</h2></div></div>
   {transactions.length===0?<p className="wallet-empty">अभी कोई INR Wallet transaction नहीं है।</p>:<div className="wallet-orders">{transactions.map(t=><article key={t.id}><div><strong>{reasonLabel[t.reason]||t.reason}</strong><span>{new Date(t.createdAt).toLocaleString("hi-IN")}</span><small>Balance after transaction: {money(t.balanceAfterRupees)}</small></div><div className="wallet-order-status"><span data-status={t.direction==="credit"?"paid":"pending"}>{t.direction==="credit"?"+":"−"}{money(t.amountRupees)}</span></div></article>)}</div>}
  </section>
  <footer className="wallet-footer"><span>Karma Phal Jyotish · INR Wallet</span><span>सुरक्षित भुगतान · INR ledger</span></footer>
 </main>;
}
