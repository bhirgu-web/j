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
type CatalogueStats = { total: number; verified: number; pending: number; statuses: Record<string, number>; sources: Record<string, number>; latestCreatedAt: string | null; customerSearchReady: boolean };
type Checks = { sourceIdentity: boolean; administrativeHierarchy: boolean; coordinates: boolean; timeZone: boolean };
const emptyChecks: Checks = { sourceIdentity: false, administrativeHierarchy: false, coordinates: false, timeZone: false };

export default function BirthPlaceReviewPage() {
  const router = useRouter();
  const [items, setItems] = useState<Place[]>([]);
  const [stats, setStats] = useState<CatalogueStats | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [candidateJson, setCandidateJson] = useState("");
  const [candidateFileName, setCandidateFileName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [batchProgress, setBatchProgress] = useState("");
  const [batchFailures, setBatchFailures] = useState<Array<{ record: number; message: string }>>([]);
  const [selectedId, setSelectedId] = useState("");
  const [notes, setNotes] = useState("");
  const [checks, setChecks] = useState<Checks>(emptyChecks);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const allChecked = Object.values(checks).every(Boolean);
  const canSubmit = roles.includes("admin") || roles.includes("super_admin");
  const canReview = roles.includes("super_admin");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const meResponse = await fetch("/api/admin/auth/me", { cache: "no-store" });
      const me = await meResponse.json().catch(() => ({}));
      if (meResponse.status === 401) { router.replace("/login"); return; }
      if (!meResponse.ok) throw new Error(me.message ?? "Admin session load नहीं हुआ।");
      const currentRoles: string[] = Array.isArray(me.roles) ? me.roles : [];
      setRoles(currentRoles);
      if (currentRoles.includes("super_admin")) {
        const [statsResponse, queueResponse] = await Promise.all([
          fetch("/api/admin/locations/birth/stats", { cache: "no-store" }),
          fetch("/api/admin/locations/birth/pending", { cache: "no-store" }),
        ]);
        const [statsData, queueData] = await Promise.all([
          statsResponse.json().catch(() => ({})),
          queueResponse.json().catch(() => ({})),
        ]);
        if (statsResponse.status === 401 || queueResponse.status === 401) { router.replace("/login"); return; }
        if (!statsResponse.ok) throw new Error(statsData.message ?? "Catalogue stats load नहीं हुए।");
        if (!queueResponse.ok) throw new Error(queueData.message ?? "Birth-place review queue load नहीं हुई।");
        setStats(statsData as CatalogueStats);
        const rows: Place[] = Array.isArray(queueData) ? queueData : [];
        setItems(rows);
        setSelectedId((current) => current && rows.some((item) => item.id === current) ? current : "");
      } else {
        setStats(null);
        setItems([]);
        setSelectedId("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review queue load नहीं हुई।");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function submitCandidate() {
    setSubmitting(true); setError(""); setNotice(""); setBatchProgress(""); setBatchFailures([]);
    let lines: string[] = [];
    let retryLines: string[] = [];
    let nextOffset = 0;
    try {
      lines = candidateJson.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (lines.length === 0) throw new Error("कम-से-कम एक JSONL candidate line दें।");
      const candidates = lines.map((line, index) => {
        try {
          const value = JSON.parse(line) as unknown;
          if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("JSON object required");
          return value;
        } catch (e) {
          throw new Error("Line " + (index + 1) + ": " + (e instanceof Error ? e.message : "Invalid JSON"));
        }
      });
      let submitted = 0;
      let failed = 0;
      const failureDetails: Array<{ record: number; message: string }> = [];
      const batchCount = Math.ceil(candidates.length / 100);
      for (let offset = 0; offset < candidates.length; offset += 100) {
        nextOffset = offset;
        const batch = candidates.slice(offset, offset + 100);
        setBatchProgress("Batch " + (Math.floor(offset / 100) + 1) + "/" + batchCount + " · " + offset + "/" + candidates.length);
        const response = await fetch("/api/admin/locations/birth/references/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ candidates: batch }),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) { router.replace("/login"); return; }
        if (!response.ok) throw new Error(data.message ?? "Batch submission रुक गई।");
        if (!Array.isArray(data.results) || data.total !== batch.length ||
            !Number.isInteger(data.submitted) || !Number.isInteger(data.failed) ||
            data.submitted < 0 || data.failed < 0 || data.submitted + data.failed !== batch.length) {
          throw new Error("Batch response अधूरा या invalid है; इस batch को retry के लिए सुरक्षित रखा गया है।");
        }
        const seen = new Set<number>();
        let rowSubmitted = 0;
        let rowFailed = 0;
        for (const result of data.results) {
          const localIndex = result?.index;
          if (!Number.isInteger(localIndex) || localIndex < 0 || localIndex >= batch.length ||
              seen.has(localIndex) || !["submitted", "failed"].includes(result.status)) {
            throw new Error("Batch response में record status/index invalid है; इस batch को retry के लिए सुरक्षित रखा गया है।");
          }
          seen.add(localIndex);
          if (result.status === "submitted") {
            rowSubmitted++;
          } else {
            rowFailed++;
            failureDetails.push({ record: offset + localIndex + 1, message: String(result.message ?? "Candidate submission failed.") });
            retryLines.push(lines[offset + localIndex]);
          }
        }
        if (seen.size !== batch.length || rowSubmitted !== data.submitted || rowFailed !== data.failed) {
          throw new Error("Batch response count match नहीं हुआ; इस batch को retry के लिए सुरक्षित रखा गया है।");
        }
        submitted += rowSubmitted;
        failed += rowFailed;
        setBatchFailures([...failureDetails]);
        nextOffset = offset + batch.length;
      }
      setCandidateJson(retryLines.join("\n"));
      if (retryLines.length === 0) setCandidateFileName("");
      setBatchProgress("");
      setNotice("Import पूरा हुआ: " + submitted + " pending submit, " + failed + " failed. " + (failed > 0 ? "केवल failed JSONL records retry के लिए textbox में रखे हैं। " : "सभी input records submit हो गए। ") + "सभी सफल records pending हैं; customer search में तभी आएँगे जब अलग reviewer verify करेगा।");
      if (canReview) await load();
    } catch (e) {
      if (lines.length > 0) setCandidateJson([...retryLines, ...lines.slice(nextOffset)].join("\n"));
      setError(e instanceof Error ? e.message : "Candidate batch submit नहीं हुआ। Unconfirmed records textbox में सुरक्षित रखे हैं।");
    } finally {
      setSubmitting(false);
    }
  }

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
    {canSubmit && <section style={panel}>
      <h2 style={{ marginTop: 0 }}>Sourced candidate submit करें</h2>
      <p style={muted}>Candidate builder की JSONL file की lines paste करें। यह 100 records के batches में submit होगी। GeoNames candidate में crosswalk evidence, reviewer ID और reviewed timestamp मौजूद होने चाहिए। हर successful record pending रहेगा।</p>
      <label style={field}>JSONL file चुनें (.jsonl / .ndjson / .txt)
        <input type="file" accept=".jsonl,.ndjson,.txt,application/x-ndjson,text/plain" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const content = await file.text(); setCandidateJson(content); setCandidateFileName(file.name); setError(""); } catch { setError("JSONL file पढ़ी नहीं जा सकी।"); } }} />
      </label>
      {candidateFileName && <p style={muted}>Selected file: {candidateFileName}</p>}
      <p style={muted}>या JSONL lines नीचे paste करें:</p>
      <textarea value={candidateJson} onChange={e => { setCandidateJson(e.target.value); setCandidateFileName(""); }} rows={7} style={{ display: "block", width: "100%", padding: 10, fontFamily: "monospace" }} placeholder='हर line पर एक JSON candidate…' />
      <button disabled={submitting || !candidateJson.trim()} onClick={() => void submitCandidate()} style={{ marginTop: 10, padding: "10px 16px" }}>{submitting ? "Submitting…" : "Submit JSONL batch"}</button>
       {batchProgress && <p style={muted} role="status">{batchProgress}</p>}
      {batchFailures.length > 0 && <div role="alert" style={{ marginTop: 12, padding: 12, background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 8 }}>
        <strong>Failed records ({batchFailures.length})</strong>
        <ul style={{ maxHeight: 220, overflowY: "auto", paddingLeft: 22 }}>
          {batchFailures.slice(0, 100).map(item => <li key={item.record}>Record #{item.record}: {item.message}</li>)}
        </ul>
        {batchFailures.length > 100 && <p style={muted}>पहले 100 errors दिखाए गए हैं। बाकी errors भी batch response में दर्ज हुए हैं।</p>}
      </div>}
    </section>}
    {canReview && stats && <section style={panel}>
      <h2 style={{ marginTop: 0 }}>Customer place-search readiness</h2>
      <p style={muted}>यह आँकड़े birth_place_references से हैं। केवल independently verified records ही Kundli/Panchang autocomplete में आते हैं; district/tehsil directory इसमें शामिल नहीं है।</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
        <article><small style={muted}>Total records</small><h2>{stats.total}</h2></article>
        <article><small style={muted}>Verified / searchable</small><h2>{stats.verified}</h2></article>
        <article><small style={muted}>Pending review</small><h2>{stats.pending}</h2></article>
      </div>
      <p role="status" style={{ color: stats.customerSearchReady ? "#176b3a" : "#9a3412" }}>
        {stats.customerSearchReady ? "At least one verified place is available for customer search." : "अभी कोई verified place नहीं है — इसलिए Kundli/Panchang में city/village suggestions खाली रहेंगे।"}
      </p>
      <p style={muted}>Source breakdown: {Object.entries(stats.sources).map(([source, count]) => source + ": " + count).join(" · ") || "कोई source record नहीं"} · Last candidate: {stats.latestCreatedAt ? new Date(stats.latestCreatedAt).toLocaleString("en-IN") : "—"}</p>
    </section>}
    {canReview && <section style={panel}>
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
    </section>}
    {canReview && selected && <section style={panel}>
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
