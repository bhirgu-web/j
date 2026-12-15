"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = "/api/admin";
type Place = {
  id: string; localityName: string; localityType: string; subdistrictName: string;
  districtName: string; stateProvinceName: string; countryName: string; countryCode: string;
  latitude: number; longitude: number; elevationMeters: number; timeZone: string;
  sourceProvider: string; sourcePlaceId: string; sourceEvidenceUrl: string | null;
  sourceDatasetVersion: string | null; sourceDatasetLicense: string | null;
  submittedByUserId: string | null; createdAt: string; displayLabel: string;
};
const checks = [
  ["sourceIdentity", "स्रोत की पहचान और प्रामाणिकता जाँची"],
  ["administrativeHierarchy", "गाँव/शहर, तहसील, जिला, राज्य और देश का क्रम जाँचा"],
  ["coordinates", "अक्षांश और देशांतर स्वतंत्र रूप से जाँचे"],
  ["elevation", "Elevation का वास्तविक स्रोत और मान स्वतंत्र रूप से जाँचा"],
  ["timeZone", "IANA timezone और स्थानीय civil-time नियम जाँचे"],
] as const;

export default function BirthLocationReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<Place[]>([]);
  const [selected, setSelected] = useState<Place | null>(null);
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(API + path, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) router.replace("/login");
    if (!response.ok) throw new Error(data.message ?? "अनुरोध पूरा नहीं हुआ।");
    return data;
  }, [router]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const rows = await api("/locations/birth/pending");
      setItems(Array.isArray(rows) ? rows : []);
      setSelected(current => current ? (rows as Place[]).find(row => row.id === current.id) ?? null : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "स्थान समीक्षा सूची लोड नहीं हुई।");
    } finally { setLoading(false); }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  function open(place: Place) {
    setSelected(place); setNotes(""); setConfirmed({}); setError(""); setNotice("");
  }

  async function verify() {
    if (!selected) return;
    if (notes.trim().length < 20) { setError("समीक्षा टिप्पणी कम-से-कम 20 अक्षरों की होनी चाहिए।"); return; }
    if (checks.some(([key]) => confirmed[key] !== true)) { setError("पाँचों स्वतंत्र जाँचों की पुष्टि आवश्यक है।"); return; }
    setSaving(true); setError(""); setNotice("");
    try {
      await api("/locations/birth/references/" + encodeURIComponent(selected.id) + "/verify", {
        method: "POST",
        body: JSON.stringify({
          verificationNotes: notes.trim(),
          verificationChecks: Object.fromEntries(checks.map(([key]) => [key, true])),
        }),
      });
      setNotice("स्थान सत्यापित हुआ और अब verified directory में उपलब्ध होगा।");
      setSelected(null); setNotes(""); setConfirmed({});
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "स्थान सत्यापित नहीं हुआ।");
    } finally { setSaving(false); }
  }

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTROL PANEL</small></span></a>
      <div className="admin-side-label">WORKSPACE</div>
      <a href="/">▦　Overview</a>
      <a href="/pandits">♙　Pandit Verification</a>
      <a className="admin-side-active" href="/locations/birth">⌖　Birth Location Review</a>
      <a href="/research/ephemeris">◉　Ephemeris Research</a>
      <div className="admin-sidebar-bottom"><span>Independent project</span><strong>Karma Phal Jyotish</strong><small>Phase 1 · Development</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar">
        <div><span className="admin-eyebrow">GEOGRAPHIC REFERENCE DATA</span><h1>जन्म स्थान सत्यापन</h1></div>
        <button className="admin-ghost" onClick={() => void load()} disabled={loading}>Refresh</button>
      </header>
      <p className="admin-muted">केवल स्वतंत्र स्रोत-जाँच के बाद ही स्थान public verified search में आएगा। Submitter स्वयं अपना स्थान सत्यापित नहीं कर सकता।</p>
      {error && <p className="admin-error admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <div className="admin-panel-heading"><div><span className="admin-eyebrow">REVIEW QUEUE</span><h2>Pending / Needs review ({items.length})</h2><p>पहले पूरा administrative hierarchy और evidence देखें।</p></div></div>
        {loading ? <p className="admin-muted">स्थान लोड हो रहे हैं…</p> : !items.length ? <p className="admin-muted">अभी कोई pending स्थान नहीं है।</p> :
          <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>स्थान</th><th>Coordinates</th><th>Timezone</th><th>स्रोत</th><th>कार्रवाई</th></tr></thead><tbody>
            {items.map(place => <tr key={place.id}>
              <td><strong>{place.localityName}</strong><small>{place.displayLabel}</small><small>{place.localityType} · {place.countryCode}</small></td>
              <td>{Number(place.latitude).toFixed(5)}, {Number(place.longitude).toFixed(5)}<small>Elevation {Number(place.elevationMeters)} m</small></td>
              <td>{place.timeZone}</td>
              <td>{place.sourceProvider}<small>{place.sourcePlaceId}</small><small>Dataset: {place.sourceDatasetVersion || "not recorded"} · {place.sourceDatasetLicense || "license not recorded"}</small>{place.sourceEvidenceUrl && <small><a href={place.sourceEvidenceUrl} target="_blank" rel="noreferrer">Evidence source ↗</a></small>}</td>
              <td><button className="admin-table-action" onClick={() => open(place)}>Review</button></td>
            </tr>)}
          </tbody></table></div>}
      </section>
      {selected && <section className="admin-panel">
        <div className="admin-panel-heading"><div><span className="admin-eyebrow">INDEPENDENT REVIEW</span><h2>{selected.localityName}</h2><p>{selected.displayLabel}</p></div><button className="admin-table-action" onClick={() => setSelected(null)}>बंद करें</button></div>
        <div className="pandit-detail-grid">
          {[["Locality",selected.localityName],["Subdistrict / Tehsil",selected.subdistrictName],["District",selected.districtName],["State",selected.stateProvinceName],["Country",selected.countryName],["Country code",selected.countryCode],["Latitude",String(selected.latitude)],["Longitude",String(selected.longitude)],["Elevation",String(selected.elevationMeters)+" m"],["IANA timezone",selected.timeZone],["Provider",selected.sourceProvider],["Provider ID",selected.sourcePlaceId],["Dataset version",selected.sourceDatasetVersion || "Not recorded"],["Dataset license",selected.sourceDatasetLicense || "Not recorded"]].map(([label,value]) => <article key={label}><small>{label}</small><strong>{value}</strong></article>)}
        </div>
        {selected.sourceEvidenceUrl && <p><a href={selected.sourceEvidenceUrl} target="_blank" rel="noreferrer">मूल स्रोत evidence खोलें ↗</a></p>}
        <div className="pandit-detail-block">
          <h3>स्वतंत्र सत्यापन चेकलिस्ट</h3>
          <p className="admin-muted">हर बिंदु को वास्तविक स्रोत से जाँचने के बाद ही tick करें। केवल candidate record में मौजूद जानकारी को देखकर पुष्टि न करें।</p>
          {checks.map(([key,label]) => <label key={key} style={{display:"flex",gap:10,alignItems:"flex-start",margin:"14px 0"}}>
            <input type="checkbox" checked={confirmed[key]===true} onChange={e => setConfirmed(current => ({...current,[key]:e.target.checked}))}/>
            <span>{label}</span>
          </label>)}
          <label>समीक्षा टिप्पणी / स्रोतों का विवरण<textarea value={notes} onChange={e => setNotes(e.target.value)} rows={5} maxLength={2000} placeholder="कौन-से स्वतंत्र आधिकारिक स्रोत देखे, coordinates/timezone कैसे cross-check किए, और किसी अंतर का समाधान कैसे किया…"/></label>
          <button className="admin-primary" disabled={saving || notes.trim().length<20 || checks.some(([key])=>confirmed[key]!==true)} onClick={() => void verify()}>{saving ? "सत्यापन सेव हो रहा है…" : "पाँचों जाँचों के बाद स्थान सत्यापित करें"}</button>
          <p className="admin-muted">Verification immutable historical event नहीं बल्कि नियंत्रित directory status है; कार्रवाई audit log में दर्ज होती है। गलत candidate को verified न करें।</p>
        </div>
      </section>}
    </section>
  </main>;
}
