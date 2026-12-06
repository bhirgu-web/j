"use client";
import { useEffect, useState } from "react";

type Earning = { id: string; bookingId: string; sessionId: string; currency: string; amountPaise: string | number | null; status: string; createdAt: string };
type Settlement = { id: string; batchNumber: string; currency: string; amountPaise: string | number; status: string; paymentReference: string | null; paidAt: string | null; createdAt: string };
type FinanceData = { earnings: Earning[]; settlements: Settlement[] };
const statusLabel: Record<string,string> = { policy_pending:"आर्थिक नीति तय होना बाकी", eligible:"सेटलमेंट के लिए पात्र", held:"रोक", settled:"भुगतान दर्ज", reversed:"रिवर्सल" };
const settlementLabel: Record<string,string> = { draft:"ड्राफ्ट", pending_review:"समीक्षा बाकी", approved:"स्वीकृत", paid:"भुगतान दर्ज", rejected:"अस्वीकृत", reversed:"रिवर्सल" };
function money(value: string | number | null) {
  if (value === null || value === undefined) return "अभी निर्धारित नहीं";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(amount / 100);
}
export default function FinancePage() {
  const [data,setData] = useState<FinanceData>({earnings:[],settlements:[]});
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState("");
  useEffect(() => {
    let live = true;
    fetch("/api/pandit/finance",{cache:"no-store"})
      .then(async response => {
        const body = await response.json();
        if (response.status === 401) { window.location.href="/login"; return null; }
        if (!response.ok) throw new Error(body.message ?? "Finance विवरण लोड नहीं हुआ।");
        return body as FinanceData;
      })
      .then(value => { if (live && value) setData(value); })
      .catch(reason => { if (live) setError(reason instanceof Error ? reason.message : "कनेक्शन समस्या"); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  },[]);
  return <><header className="bar"><span className="om">ॐ</span><div><div className="brand">कर्म फल ज्योतिष</div><div className="sub">PANDIT PORTAL</div></div><a className="button" style={{marginLeft:"auto"}} href="/">डैशबोर्ड</a></header>
    <main className="wrap"><span className="eyebrow">PARTNER WORKSPACE</span><h1 className="title">मेरी कमाई और भुगतान</h1>
      <p className="muted" style={{color:"#756b75"}}>यहाँ केवल आपके अपने consultation earnings और settlement records दिखते हैं। भुगतान केवल Admin द्वारा बाहरी भुगतान दर्ज करने के बाद paid दिखेगा।</p>
      {error&&<p className="error" role="alert">{error}</p>}
      {busy?<p>Finance विवरण लोड हो रहा है…</p>:<>
        <section className="card" style={{marginTop:18}}><h2>कमाई का विवरण</h2>
          {data.earnings.length===0?<p>अभी कोई earning entry उपलब्ध नहीं है।</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr><th align="left">Booking</th><th align="left">राशि</th><th align="left">स्थिति</th><th align="left">तारीख</th></tr></thead><tbody>{data.earnings.map(item=><tr key={item.id}><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{item.bookingId.slice(0,8)}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{money(item.amountPaise)}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{statusLabel[item.status]??item.status}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{new Date(item.createdAt).toLocaleDateString("hi-IN")}</td></tr>)}</tbody></table></div>}
        </section>
        <section className="card" style={{marginTop:18}}><h2>सेटलमेंट इतिहास</h2>
          {data.settlements.length===0?<p>अभी कोई settlement दर्ज नहीं है।</p>:<div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr><th align="left">Batch</th><th align="left">राशि</th><th align="left">स्थिति</th><th align="left">Payment reference</th></tr></thead><tbody>{data.settlements.map(item=><tr key={item.id}><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{item.batchNumber}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{money(item.amountPaise)}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{settlementLabel[item.status]??item.status}</td><td style={{padding:"10px 6px",borderTop:"1px solid #eee"}}>{item.paymentReference??"—"}</td></tr>)}</tbody></table></div>}
        </section>
      </>}
      <p className="notice" style={{marginTop:18}}>Coin-to-INR valuation, Pandit share, commission और tax policy अभी अनुमोदित नहीं हैं। इसलिए नीति तय होने तक INR payable amount नहीं बनाया जाएगा।</p>
    </main></>;
}
