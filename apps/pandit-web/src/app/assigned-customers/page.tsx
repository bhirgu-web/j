"use client";
import { useCallback, useEffect, useState } from "react";

type Assigned = {
  customer_id: string;
  resource_type: "kundli" | "consultation" | "prediction" | "remedy";
  resource_id: string | null;
  assigned_at_utc: string;
  consent_granted_at_utc: string;
  consent_expires_at_utc: string | null;
};
const labels: Record<Assigned["resource_type"], string> = {
  kundli: "Kundli", consultation: "Consultation", prediction: "Prediction", remedy: "Upaya / Remedy",
};
export default function AssignedCustomersPage() {
  const [items, setItems] = useState<Assigned[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/pandit/astrology/practitioner/assigned-customers", { cache: "no-store" });
      const data = await response.json();
      if (response.status === 401) { window.location.href = "/login"; return; }
      if (!response.ok) throw new Error(data.message || "Assigned customer सूची उपलब्ध नहीं है।");
      setItems(Array.isArray(data) ? data : []);
    } catch (e) { setError(e instanceof Error ? e.message : "कनेक्शन समस्या"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return <><header className="bar"><span className="om">ॐ</span><div><div className="brand">कर्म फल ज्योतिष</div><div className="sub">PANDIT PORTAL</div></div><a className="button" style={{marginLeft:"auto"}} href="/">डैशबोर्ड</a><button className="button" onClick={() => void load()}>Refresh</button></header>
    <main className="wrap"><span className="eyebrow">CUSTOMER PRIVACY WORKSPACE</span><h1 className="title">Assigned Customers</h1>
      <p className="muted" style={{color:"#756b75"}}>यहाँ केवल वही customer references दिखेंगे जिनके लिए आपका active assignment और customer की valid consent दोनों उपलब्ध हैं। यह सूची जन्म-विवरण, संपर्क जानकारी या Kundli content नहीं दिखाती।</p>
      {error && <p className="error" role="alert">{error}</p>}
      <section className="card" style={{marginTop:18}}><h2>सक्रिय अनुमतियाँ</h2>
        {loading ? <p>लोड हो रहा है…</p> : items.length === 0 ? <p>अभी कोई active assignment + consent उपलब्ध नहीं है।</p> :
          <div className="grid">{items.map((item, index) => <article className="card" key={item.customer_id + item.resource_type + (item.resource_id || "all") + index}>
            <h3>Customer reference</h3><p>{item.customer_id}</p><p><strong>सेवा:</strong> {labels[item.resource_type]}</p>
            <p><strong>Resource:</strong> {item.resource_id || "इस सेवा के सभी assigned resources"}</p>
            <p><strong>Assignment:</strong> {new Date(item.assigned_at_utc).toLocaleString("hi-IN")}</p>
            <p><strong>Consent:</strong> {new Date(item.consent_granted_at_utc).toLocaleString("hi-IN")}</p>
            <p><strong>समाप्ति:</strong> {item.consent_expires_at_utc ? new Date(item.consent_expires_at_utc).toLocaleString("hi-IN") : "निर्धारित नहीं"}</p>
          </article>)}</div>}
      </section>
      <p className="notice" style={{marginTop:16}}>किसी ग्राहक का व्यक्तिगत रिकॉर्ड खोलने के लिए अलग resource-level authorization आवश्यक है। इस पेज पर दिखना किसी अन्य Kundli, prediction या remedy को देखने की अनुमति नहीं देता।</p>
    </main></>;
}
