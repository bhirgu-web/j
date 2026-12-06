"use client";
import "./wallet.css";
import Script from "next/script";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
type Wallet = { balanceCoins: number; currency: string };
type Package = { id: string; code: string; display_name: string; description?: string | null; coinAmount: number; priceRupees: number };
type Order = { id: string; orderNumber: string; coinAmount: number; amountRupees: number; status: string; createdAt: string };
type Notice = {id:string;type:string;payload:Record<string,unknown>;bookingNumber:string;createdAt:string;readAt:string|null};
type Transaction = { id:string; direction:string; reason:string; amountCoins:number; balanceAfter:number; createdAt:string };
type CashfreeInstance = { checkout: (options: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<unknown> };
declare global { interface Window { Cashfree?: (options: { mode: "sandbox" | "production" }) => CashfreeInstance } }
const money = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
const statusLabel: Record<string,string> = { pending:"भुगतान लंबित", paid:"सफल", failed:"असफल", needs_reconciliation:"जाँच जारी" };
export default function WalletPage() {
  const router = useRouter();
  const [wallet,setWallet] = useState<Wallet|null>(null);
  const [packages,setPackages] = useState<Package[]>([]);
  const [orders,setOrders] = useState<Order[]>([]);
  const [transactions,setTransactions] = useState<Transaction[]>([]);
  const [notices,setNotices] = useState<Notice[]>([]);
  const [busy,setBusy] = useState(true);
  const [active,setActive] = useState<string|null>(null);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [sdkReady,setSdkReady] = useState(false);
  const load = useCallback(async () => {
    setError("");
    const [w,p,o] = await Promise.all([
      fetch("/api/customer/wallet",{cache:"no-store"}),
      fetch("/api/customer/wallet/packages",{cache:"no-store"}),
      fetch("/api/customer/wallet/orders",{cache:"no-store"})
    ]);
    if (w.status===401 || p.status===401 || o.status===401) { router.replace("/login?next=/wallet"); return; }
    const [t,n]=await Promise.all([fetch("/api/customer/wallet/transactions",{cache:"no-store"}),fetch("/api/customer/consultations/notifications",{cache:"no-store"})]);
    const [wd,pd,od,td,nd] = await Promise.all([w.json(),p.json(),o.json(),t.json(),n.ok?n.json():Promise.resolve([])]);
    if(!w.ok || !p.ok || !o.ok || !t.ok) throw new Error(wd.message||pd.message||od.message||"Wallet डेटा लोड नहीं हुआ।");
    setWallet(wd); setPackages(pd); setOrders(od); setTransactions(td); setNotices(nd);
  },[router]);
  useEffect(()=>{ load().catch(e=>setError(e instanceof Error?e.message:"Wallet लोड नहीं हुआ।")).finally(()=>setBusy(false)); const timer=setInterval(()=>{void fetch("/api/customer/consultations/notifications",{cache:"no-store"}).then(r=>r.ok?r.json():[]).then(setNotices).catch(()=>{});},15000);return()=>clearInterval(timer); },[load]);
  async function markNoticeRead(id:string){try{const r=await fetch("/api/customer/consultations/notifications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({notificationId:id})});if(!r.ok)return;const n=await fetch("/api/customer/consultations/notifications",{cache:"no-store"});if(n.ok)setNotices(await n.json());}catch{/* next poll retries */}}
  const refreshOrder = useCallback(async (id:string) => {
    setActive(id); setError(""); setMessage("");
    try {
      const response=await fetch("/api/customer/wallet/orders/"+encodeURIComponent(id)+"/reconcile",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
      const data=await response.json();
      if(!response.ok) throw new Error(data.message||"भुगतान की पुष्टि अभी नहीं हो पाई।");
      if(data.status==="paid") setMessage("भुगतान सत्यापित है और coins wallet में जोड़ दिए गए हैं।");
      else setMessage("भुगतान की स्थिति अभी स्पष्ट नहीं है। दोबारा भुगतान न करें; थोड़ी देर बाद फिर जाँचें।");
      await load();
    } catch(e) { setError(e instanceof Error?e.message:"भुगतान की जाँच विफल रही।"); }
    finally { setActive(null); }
  },[load]);
  useEffect(()=>{
    const returnedOrderId = new URLSearchParams(window.location.search).get("order_id");
    if (returnedOrderId) void refreshOrder(returnedOrderId);
  },[refreshOrder]);
  async function buy(item:Package) {
    setActive(item.id); setError(""); setMessage("");
    try {
      const key=crypto.randomUUID();
      const created=await fetch("/api/customer/wallet/orders",{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({packageId:item.id})});
      const order=await created.json();
      if(!created.ok) throw new Error(order.message||"Recharge order नहीं बन पाया।");
      const checkout=await fetch("/api/customer/wallet/checkout",{method:"POST",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({purchaseOrderId:order.id})});
      const session=await checkout.json();
      if(!checkout.ok) throw new Error(session.message||"Cashfree checkout शुरू नहीं हो पाया।");
      if(!session.paymentSessionId) throw new Error("Payment session उपलब्ध नहीं है।");
      if(!window.Cashfree) throw new Error("Secure payment window अभी लोड नहीं हुई। कृपया फिर प्रयास करें।");
      const cf=window.Cashfree({mode:session.environment==="production"?"production":"sandbox"});
      await cf.checkout({paymentSessionId:session.paymentSessionId,redirectTarget:"_self"});
    } catch(e) { setError(e instanceof Error?e.message:"Recharge शुरू नहीं हो पाया।"); await load().catch(()=>{}); }
    finally { setActive(null); }
  }
  return <main className="wallet-page">
    <Script src="https://sdk.cashfree.com/js/v3/cashfree.js" strategy="afterInteractive" onLoad={()=>setSdkReady(true)} onError={()=>setError("Payment SDK लोड नहीं हुई। कृपया बाद में प्रयास करें।")}/>
    <header className="wallet-header"><a href="/" className="wallet-brand"><span>ॐ</span><strong>कर्म फल ज्योतिष</strong></a><div><a href="/consultations">मेरे परामर्श</a><a href="/account">मेरा खाता</a><button onClick={()=>load().catch(e=>setError(e.message))}>रिफ्रेश</button></div></header>
    <section className="wallet-hero"><p className="wallet-kicker">CONSULTATION WALLET</p><h1>आपका परामर्श वॉलेट</h1><p>Coins का उपयोग केवल प्लेटफ़ॉर्म पर ज्योतिष परामर्श के लिए होगा।</p>
      <div className="wallet-balance"><span>उपलब्ध Coins</span><strong>{busy?"—":(wallet?.balanceCoins??0).toLocaleString("en-IN")}</strong><small>यह राशि INR नहीं है और सीधे उत्पाद/पूजा खरीदने के लिए उपयोग नहीं होगी।</small></div>
    </section>
    <section className="wallet-content">    {notices.length>0&&<section style={{marginTop:18,padding:16,border:"1px solid #e8d7b8",borderRadius:14,background:"#fffaf0"}}><p className="wallet-kicker">CONSULTATION ALERTS</p><h2>परामर्श सूचनाएँ</h2><div style={{display:"grid",gap:10}}>{notices.map(n=><article key={n.id} style={{padding:12,borderRadius:10,background:"#fff",border:"1px solid #eee1cc"}}><strong>{n.type==="balance_warning"?"एक मिनट का balance alert":n.type==="balance_exhausted"?"परामर्श समाप्त": "परामर्श billing alert"}</strong><p>{n.type==="balance_warning"?"आपके wallet में अधिकतम एक मिनट का consultation balance शेष है। समय समाप्त होने से पहले recharge कर लें; recharge से बंद session अपने-आप फिर शुरू नहीं होगा.":n.type==="balance_exhausted"?"Wallet balance समाप्त होने के कारण आपका consultation session बंद कर दिया गया है। नया session शुरू करने के लिए recharge करके Pandit से नई booking करें।":"आपके consultation billing में समस्या आई है। Support से संपर्क करें।"}</p><small>{n.bookingNumber} · {new Date(n.createdAt).toLocaleString("hi-IN")}</small>{!n.readAt&&<button style={{marginLeft:10}} onClick={()=>void markNoticeRead(n.id)}>पढ़ लिया</button>}</article>)}</div></section>}
<div className="wallet-section-title"><div><p className="wallet-kicker">ADD BALANCE</p><h2>Recharge पैकेज</h2></div><span>सभी कीमतें INR में</span></div>
      {busy?<p>Wallet जानकारी लोड हो रही है…</p>:packages.length===0?<p className="wallet-empty">Recharge पैकेज अभी उपलब्ध नहीं हैं। Admin द्वारा coin packages और उनकी कीमतें प्रकाशित होने के बाद यहाँ दिखाई देंगी।</p>:<div className="wallet-packages">{packages.map(item=><article className="wallet-package" key={item.id}><span className="wallet-coin">✦</span><h3>{item.display_name}</h3><strong>{item.coinAmount.toLocaleString("en-IN")} Coins</strong><p>{item.description||"परामर्श के लिए wallet balance"}</p><div className="wallet-price">{money(item.priceRupees)}</div><button disabled={!!active||!sdkReady} onClick={()=>buy(item)}>{active===item.id?"तैयार हो रहा है…":!sdkReady?"Payment लोड हो रहा है…":"Recharge करें"}</button></article>)}</div>}
      <div className="wallet-notice">भुगतान के बाद coins केवल Cashfree की server-side पुष्टि पर जोड़े जाएंगे। यदि भुगतान की स्थिति लंबित हो, तो दोबारा भुगतान न करें।</div>
      <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">ACTIVITY</p><h2>Recharge इतिहास</h2></div></div>
      {orders.length===0?<p className="wallet-empty">अभी कोई recharge order नहीं है।</p>:<div className="wallet-orders">{orders.map(order=><article key={order.id}><div><strong>{order.orderNumber}</strong><span>{order.coinAmount.toLocaleString("en-IN")} Coins · {money(order.amountRupees)}</span><small>{new Date(order.createdAt).toLocaleString("hi-IN")}</small></div><div className="wallet-order-status"><span data-status={order.status}>{statusLabel[order.status]||order.status}</span>{order.status!=="paid"&&<button disabled={!!active} onClick={()=>refreshOrder(order.id)}>{active===order.id?"जाँच हो रही है…":"भुगतान जाँचें"}</button>}</div></article>)}</div>}
      <div className="wallet-section-title wallet-orders-title"><div><p className="wallet-kicker">LEDGER</p><h2>Coins लेन-देन</h2></div></div>
      {transactions.length===0?<p className="wallet-empty">अभी कोई coin transaction दर्ज नहीं है।</p>:<div className="wallet-orders">{transactions.map(tx=><article key={tx.id}><div><strong>{tx.reason==="purchase"?"Recharge credit":tx.reason==="consultation_spend"?"परामर्श खर्च":tx.reason}</strong><span>{new Date(tx.createdAt).toLocaleString("hi-IN")}</span></div><div className="wallet-order-status"><strong>{tx.direction==="credit"?"+":"−"}{tx.amountCoins.toLocaleString("en-IN")} Coins</strong><small>शेष: {tx.balanceAfter.toLocaleString("en-IN")}</small></div></article>)}</div>}
      {message&&<p className="wallet-success" role="status">{message}</p>}{error&&<p className="wallet-error" role="alert">{error}</p>}
    </section>
    <footer className="wallet-footer"><a href="/">मुख्य पृष्ठ</a><span>सुरक्षित परामर्श वॉलेट · सहायता के लिए संपर्क करें</span></footer>
  </main>;
}
