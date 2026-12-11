"use client";

import { useCallback, useEffect, useState } from "react";

type Provider = "pandit" | "jyotishi";
type Earning = {
  id: string;
  providerType: Provider;
  professionalProfileId: string;
  panditName: string | null;
  jyotishiName: string | null;
  bookingId: string;
  sessionId: string;
  currency: "INR";
  grossAmountPaise: string | null;
  professionalAmountPaise: string | null;
  platformCommissionPaise: string | null;
  taxWithheldPaise: string | null;
  policyVersion: string | null;
  status: string;
  holdReason: string | null;
  createdAt: string;
};
type Settlement = {
  id: string;
  batchNumber: string;
  providerType: Provider;
  panditName: string | null;
  jyotishiName: string | null;
  currency: "INR";
  amountPaise: string;
  status: string;
  preparedBy: string;
  approvedBy: string | null;
  paidRecordedBy: string | null;
  paymentReference: string | null;
  paidAt: string | null;
  reviewReason: string | null;
  createdAt: string;
  lineCount: number;
};

const earningLabels: Record<string, string> = {
  policy_pending: "Policy pending",
  eligible: "Eligible",
  held: "On hold",
  settled: "Settled",
  reversed: "Reversed",
};
const settlementLabels: Record<string, string> = {
  draft: "Draft",
  pending_review: "Pending review",
  approved: "Approved",
  paid: "Paid (recorded)",
  rejected: "Rejected",
  reversed: "Reversed",
};
const inr = (paise: string | null | undefined) =>
  paise === null || paise === undefined
    ? "Policy pending"
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(paise) / 100);
const dateLabel = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function ProfessionalFinancePage() {
  const [provider, setProvider] = useState<"" | Provider>("");
  const [earningStatus, setEarningStatus] = useState("");
  const [settlementStatus, setSettlementStatus] = useState("");
  const [earnings, setEarnings] = useState<Earning[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEarningIds, setSelectedEarningIds] = useState<string[]>([]);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (provider) params.set("providerType", provider);
      const earningParams = new URLSearchParams(params);
      const settlementParams = new URLSearchParams(params);
      if (earningStatus) earningParams.set("status", earningStatus);
      if (settlementStatus) settlementParams.set("status", settlementStatus);
      const [earningResponse, settlementResponse] = await Promise.all([
        fetch(`/api/admin/professional-finance/earnings?${earningParams.toString()}`, { cache: "no-store" }),
        fetch(`/api/admin/professional-finance/settlements?${settlementParams.toString()}`, { cache: "no-store" }),
      ]);
      const [earningData, settlementData] = await Promise.all([earningResponse.json(), settlementResponse.json()]);
      if (earningResponse.status === 401 || settlementResponse.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!earningResponse.ok) throw new Error(earningData.message ?? "Earning ledger could not be loaded.");
      if (!settlementResponse.ok) throw new Error(settlementData.message ?? "Settlement ledger could not be loaded.");
      setEarnings(earningData.items ?? []);
      setSettlements(settlementData.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Professional finance could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [provider, earningStatus, settlementStatus]);

  useEffect(() => { void load(); }, [load]);

  const createDraft = async () => {
    const selected = earnings.filter(item => selectedEarningIds.includes(item.id));
    if (!selected.length) return;
    const first = selected[0];
    if (selected.some(item => item.providerType !== first.providerType || item.professionalProfileId !== first.professionalProfileId || item.status !== "eligible" || item.professionalAmountPaise === null)) {
      setError("Select only eligible, valued earnings for one professional and one provider type.");
      return;
    }
    setActionBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/professional-finance/settlements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerType: first.providerType, professionalProfileId: first.professionalProfileId, earningEntryIds: selected.map(item => item.id) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Settlement draft could not be created.");
      setSelectedEarningIds([]);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Settlement draft could not be created.");
    } finally { setActionBusy(false); }
  };

  const submitDraft = async (id: string) => {
    setActionBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/professional-finance/settlements/" + id + "/submit", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Settlement could not be submitted.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Settlement could not be submitted.");
    } finally { setActionBusy(false); }
  };

  const cell: React.CSSProperties = { padding: "10px 12px", borderBottom: "1px solid #eee7df", textAlign: "left", verticalAlign: "top" };
  const table: React.CSSProperties = { width: "100%", borderCollapse: "collapse", minWidth: 820, fontSize: 13 };
  const panel: React.CSSProperties = { border: "1px solid #e8dfd4", borderRadius: 12, padding: 16, marginTop: 18, background: "#fff" };

  return (
    <main style={{ maxWidth: 1240, margin: "0 auto", padding: "26px 18px", color: "#29232b" }}>
      <header style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 11, letterSpacing: 2, color: "#8a6a35" }}>KARMA PHAL JYOTISH · ADMIN</div>
          <h1 style={{ margin: "6px 0" }}>Professional Finance</h1>
          <p style={{ margin: 0, color: "#746b73" }}>Pandit और Jyotishi के provider-neutral earning तथा settlement records.</p>
        </div>
        <a href="/finance" style={{ marginLeft: "auto" }}>Legacy Pandit Finance</a>
        <button type="button" onClick={() => void load()} disabled={loading}>Refresh</button>
      </header>

      <section style={panel}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
            Provider
            <select value={provider} onChange={e => setProvider(e.target.value as "" | Provider)} style={{ padding: 9, minWidth: 150 }}>
              <option value="">All providers</option>
              <option value="pandit">Pandit</option>
              <option value="jyotishi">Jyotishi</option>
            </select>
          </label>
          <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
            Earning status
            <select value={earningStatus} onChange={e => setEarningStatus(e.target.value)} style={{ padding: 9, minWidth: 170 }}>
              <option value="">All earning statuses</option>
              {Object.entries(earningLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: 5, fontSize: 13 }}>
            Settlement status
            <select value={settlementStatus} onChange={e => setSettlementStatus(e.target.value)} style={{ padding: 9, minWidth: 180 }}>
              <option value="">All settlement statuses</option>
              {Object.entries(settlementLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </section>

      {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#982c2c", borderRadius: 8 }}>{error}</p>}
      {loading && <p>Loading professional finance records…</p>}

      <section style={panel}>
        <h2 style={{ margin: "0 0 6px" }}>Earning ledger <span style={{ fontSize: 13, fontWeight: 400, color: "#756b75" }}>({earnings.length})</span></h2>
        <p style={{ color: "#756b75", fontSize: 13 }}>Amounts remain blank until an approved commercial policy and verified billing valuation exist. Only eligible, valued entries can be selected for settlement.</p>
        <button type="button" onClick={() => void createDraft()} disabled={actionBusy || selectedEarningIds.length === 0}>Create settlement draft ({selectedEarningIds.length})</button>
        <div style={{ overflowX: "auto" }}>
          <table style={table}>
            <thead><tr>{["Select", "Provider", "Booking / session", "Gross", "Professional share", "Commission", "Tax withheld", "Policy", "Status", "Created"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead>
            <tbody>
              {!loading && earnings.length === 0 && <tr><td style={cell} colSpan={10}>No earning entries found.</td></tr>}
              {earnings.map(item => <tr key={item.id}>
                <td style={cell}>{item.status === "eligible" && item.professionalAmountPaise !== null ? <input type="checkbox" aria-label={"Select earning " + item.id} checked={selectedEarningIds.includes(item.id)} onChange={e => setSelectedEarningIds(current => e.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} /> : "—"}</td>
                <td style={cell}><strong>{item.providerType === "pandit" ? "Pandit" : "Jyotishi"}</strong><div>{item.panditName ?? item.jyotishiName ?? "Profile unavailable"}</div></td>
                <td style={cell}><div>{item.bookingId.slice(0, 8)}</div><small>{item.sessionId.slice(0, 8)}</small></td>
                <td style={cell}>{inr(item.grossAmountPaise)}</td>
                <td style={cell}>{inr(item.professionalAmountPaise)}</td>
                <td style={cell}>{inr(item.platformCommissionPaise)}</td>
                <td style={cell}>{inr(item.taxWithheldPaise)}</td>
                <td style={cell}>{item.policyVersion ?? "Not approved"}</td>
                <td style={cell}>{earningLabels[item.status] ?? item.status}{item.holdReason && <div><small>{item.holdReason}</small></div>}</td>
                <td style={cell}>{dateLabel(item.createdAt)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section style={panel}>
        <h2 style={{ margin: "0 0 12px" }}>Settlement batches <span style={{ fontSize: 13, fontWeight: 400, color: "#756b75" }}>({settlements.length})</span></h2>
        <div style={{ overflowX: "auto" }}>
          <table style={table}>
            <thead><tr>{["Batch", "Provider", "Amount", "Entries", "Status", "Prepared by", "Approved by", "Payment reference", "Created", "Action"].map(x => <th key={x} style={cell}>{x}</th>)}</tr></thead>
            <tbody>
              {!loading && settlements.length === 0 && <tr><td style={cell} colSpan={10}>No settlement batches found.</td></tr>}
              {settlements.map(item => <tr key={item.id}>
                <td style={cell}><strong>{item.batchNumber}</strong>{item.reviewReason && <div><small>{item.reviewReason}</small></div>}</td>
                <td style={cell}>{item.providerType === "pandit" ? "Pandit" : "Jyotishi"}<div>{item.panditName ?? item.jyotishiName ?? "Profile unavailable"}</div></td>
                <td style={cell}>{inr(item.amountPaise)}</td>
                <td style={cell}>{item.lineCount}</td>
                <td style={cell}>{settlementLabels[item.status] ?? item.status}</td>
                <td style={cell}>{item.preparedBy.slice(0, 8)}</td>
                <td style={cell}>{item.approvedBy?.slice(0, 8) ?? "—"}</td>
                <td style={cell}>{item.paymentReference ?? "—"}{item.paidAt && <div><small>{dateLabel(item.paidAt)}</small></div>}</td>
                <td style={cell}>{dateLabel(item.createdAt)}</td>
                <td style={cell}>{item.status === "draft" ? <button type="button" disabled={actionBusy} onClick={() => void submitDraft(item.id)}>Submit for review</button> : "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <p style={{ marginTop: 18, padding: 13, background: "#fff8e8", borderRadius: 8, color: "#6e5728", fontSize: 13 }}>
        Admin can prepare and submit settlement drafts. Approval and payment recording require separate finance permissions. Recording a payment only records an externally completed bank transfer; no automatic payout is initiated.
      </p>
    </main>
  );
}
