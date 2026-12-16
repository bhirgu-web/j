"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Place = {
  id: string;
  localityName: string;
  localityType: string;
  subdistrictName: string | null;
  districtName: string;
  stateProvinceName: string;
  countryName: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  elevationMeters: number;
  timeZone: string;
  sourceProvider: string;
  sourcePlaceId: string;
  sourceEvidenceUrl: string;
  crosswalkReviewReference: string | null;
  crosswalkReviewerId: string | null;
  crosswalkReviewedAt: string | null;
  administrativeHierarchy: Array<{ level: string; name: string; code?: string }>;
  submittedByUserId: string;
  createdAt: string;
  displayLabel: string;
};
type Checks = { sourceIdentity: boolean; administrativeHierarchy: boolean; coordinates: boolean; timeZone: boolean };
const emptyChecks: Checks = { sourceIdentity: false, administrativeHierarchy: false, coordinates: false, timeZone: false };

export default function BirthPlaceReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<Place[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [notes, setNotes] = useState("");
  const [checks, setChecks] = useState<Checks>(emptyChecks);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const allChecked = Object.values(checks).every(Boolean);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/locations/birth/pending", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) { router.replace("/login"); return; }
      if (!response.ok) throw new Error(data.message ?? "Birth-place review queue load नहीं हुई।");
      setItems(Array.isArray(data) ? data : []);
      setSelectedId((current) => current && data.some((item: Place) => item.id === current) ? current : "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review queue load नहीं हुई।");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function verify() {
    if (!selected || notes.trim().length < 20 || !allChecked) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/locations/birth/references/" + encodeURIComponent(selected.id) + "/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verificationNotes: notes.trim(), verificationChecks: checks }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) { router.replace("/login"); return; }
      if (!response.ok) throw new Error(data.message ?? "Location verify नहीं हुई।");
      setNotice("Location स्वतंत्र समीक्षा के बाद verified कर दी गई।");
      setSelectedId(""); setNotes(""); setChecks(emptyChecks);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification असफल रही।");
    } finally {
      setSaving(false);
    }
  }

  const panel: React.CSSProperties = { background: "#fff", border: "1px solid #e7dfd4", borderRadius: 12, padding: 18, margin: "14px 0" };
  const muted: React.CSSProperties = { color: "#746b78", fontSize: 13 };
  const field: React.CSSProperties = { display: "block", margin: "12px 0" };

  return <main style={{ maxWidth: 1180, margin: "28px auto", padding: 20, color: "#30243a" }}>
    <a href="/" style={{ color: "#76552d" }}>← Admin Dashboard</a>
    <p style={{ letterSpacing: 2, fontSize: 11, color: "#987345", marginTop: 22 }}>LOCATION CATALOGUE GOVERNANCE</p>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div><h1 style={{ margin: "4px 0" }}>जन्म-स्थान समीक्षा</h1><p style={muted}>Pending / needs-review locations. केवल स्वतंत्र जाँच के बाद ही customer autocomplete में आएँगी।</p></div>
      <button onClick={() => void load()} disabled={loading} style={{ padding: "9px 14px" }}>Refresh</button>
    </header>
    {error && <p role="alert" style={{ color: "#b42318", background: "#fff1f0", padding: 12 }}>{error}</p>}
    {notice && <p role="status" style={{ color: "#176b3a", background: "#eefaf1", padding: 12 }}>{notice}</p>}
    <section style={panel}>
      <h2 style={{ marginTop: 0 }}>Review queue ({items.length})</h2>
      {loading ? <p style={muted}>लोड हो रहा है…</p> : items.length === 0 ? <p style={muted}>कोई pending location नहीं है।</p> :
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
          <thead><tr>{["Locality","Type","District / State","Provider","Submitted"].map(x => <th key={x} style={{ padding: 10, borderBottom: "1px solid #e7dfd4" }}>{x}</th>)}<th style={{ padding: 10, borderBottom: "1px solid #e7dfd4" }}>Action</th></tr></thead>
          <tbody>{items.map(item => <tr key={item.id} style={{ background: selectedId === item.id ? "#faf5ed" : "transparent" }}>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}><strong>{item.localityName}</strong><small style={{ display: "block", ...muted }}>{item.subdistrictName ?? "—"}</small></td>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}>{item.localityType}</td>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}>{item.districtName}<small style={{ display: "block", ...muted }}>{item.stateProvinceName}</small></td>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}>{item.sourceProvider}</td>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}>{new Date(item.createdAt).toLocaleDateString("en-IN")}</td>
            <td style={{ padding: 10, borderBottom: "1px solid #eee" }}><button onClick={() => { setSelectedId(item.id); setNotes(""); setChecks(emptyChecks); }} style={{ padding: "7px 11px" }}>Review</button></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
    {selected && <section style={panel}>
      <h2 style={{ marginTop: 0 }}>स्थान विवरण</h2>
      <h3>{selected.displayLabel}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
        <article><small style={muted}>Coordinates</small><p>{selected.latitude}, {selected.longitude}</p></article>
        <article><small style={muted}>Elevation</small><p>{selected.elevationMeters} m</p></article>
        <article><small style={muted}>IANA Timezone</small><p>{selected.timeZone}</p></article>
        <article><small style={muted}>Provider place ID</small><p>{selected.sourcePlaceId}</p></article>
      </div>
      <p><strong>Provider source: </strong><a href={selected.sourceEvidenceUrl} target="_blank" rel="noreferrer">{selected.sourceEvidenceUrl}</a></p>
      {selected.crosswalkReviewReference && <p><strong>LGD crosswalk evidence: </strong><a href={selected.crosswalkReviewReference} target="_blank" rel="noreferrer">{selected.crosswalkReviewReference}</a></p>}
      <p style={muted}>Crosswalk reviewer: {selected.crosswalkReviewerId ?? "Not supplied"} · Reviewed: {selected.crosswalkReviewedAt ? new Date(selected.crosswalkReviewedAt).toLocaleString("en-IN") : "Not supplied"}</p>
      <h3>Administrative hierarchy</h3>
      <ol>{(selected.administrativeHierarchy ?? []).map((part, index) => <li key={part.level + index}>{part.level}: {part.name}{part.code ? " (" + part.code + ")" : ""}</li>)}</ol>
      <hr style={{ border: 0, borderTop: "1px solid #e7dfd4", margin: "22px 0" }} />
      <h3>Independent verification checklist</h3>
      <p style={muted}>Crosswalk review aur independent geographic verification alag hain. Evidence ko khud open karke confirm karein. Submitter apni entry verify nahi kar sakta.</p>
      {([
        ["sourceIdentity", "Provider record aur source identity independently verify ki."],
        ["administrativeHierarchy", "Locality → tehsil → district → state hierarchy independently verify ki."],
        ["coordinates", "Coordinates aur source-backed elevation independently verify ki."],
        ["timeZone", "IANA timezone independently verify ki."],
      ] as Array<[keyof Checks, string]>).map(([key, label]) => <label key={key} style={{ display: "flex", gap: 10, alignItems: "flex-start", margin: "12px 0" }}>
        <input type="checkbox" checked={checks[key]} onChange={e => setChecks(current => ({ ...current, [key]: e.target.checked }))} />
        <span>{label}</span>
      </label>)}
      <label style={field}>Verification notes (कम-से-कम 20 characters)
        <textarea value={notes} onChange={e => setNotes(e.target.value)} minLength={20} maxLength={2000} rows={4} style={{ display: "block", width: "100%", marginTop: 6, padding: 10 }} placeholder="किन official records से जाँच की, mismatch/accuracy notes…" />
      </label>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button disabled={saving} onClick={() => { setSelectedId(""); setNotes(""); setChecks(emptyChecks); }}>Cancel</button>
        <button disabled={saving || !allChecked || notes.trim().length < 20} onClick={() => void verify()} style={{ padding: "10px 16px" }}>{saving ? "Saving…" : "Independent review: Verify location"}</button>
      </div>
    </section>}
  </main>;
}
