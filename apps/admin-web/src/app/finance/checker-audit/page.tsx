"use client";

import { useState } from "react";

type AuditItem = {
  id: string;
  batchNumber: string;
  status: string;
  createdAt: string;
  violationTypes: string[];
};
type AuditReport = {
  auditedAt: string;
  duplicateActorCount: number;
  items: AuditItem[];
  itemsTruncated: boolean;
};

export default function SettlementCheckerAuditPage() {
  const [report, setReport] = useState<AuditReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runAudit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/admin/finance/settlements/checker-separation-audit",
        { method: "GET", cache: "no-store" },
      );
      const data = await response.json();
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!response.ok) {
        throw new Error(data.message ?? "Settlement audit report load नहीं हुई।");
      }
      setReport(data as AuditReport);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Audit report load नहीं हुई।");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 980, margin: "0 auto", padding: "28px 18px", color: "#29232b" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <div>
          <div style={{ letterSpacing: 2, fontSize: 12, color: "#8a6a35" }}>KARMA PHAL JYOTISH · FINANCE</div>
          <h1 style={{ margin: "6px 0" }}>Settlement checker separation audit</h1>
        </div>
        <a href="/finance" style={{ marginLeft: "auto" }}>← Pandit Finance</a>
      </header>
      <p style={{ color: "#756b75" }}>
        यह read-only audit preparer, approver और external payment recorder के बीच सभी duplicate-actor जोड़ों को खोजता है।
        यह कोई record बदलता या payment execute नहीं करता।
      </p>
      <button type="button" onClick={() => void runAudit()} disabled={busy}>
        {busy ? "Audit चल रहा है…" : "Run read-only audit"}
      </button>
      {error && <p role="alert" style={{ padding: 12, background: "#fff0ef", color: "#9c2929" }}>{error}</p>}
      {report && (
        <section aria-live="polite" style={{ border: "1px solid #e8dfd4", borderRadius: 12, padding: 16, marginTop: 20 }}>
          <p><strong>Audit time:</strong> {new Date(report.auditedAt).toLocaleString("en-IN")}</p>
          <p><strong>Duplicate-actor batches:</strong> {report.duplicateActorCount}</p>
          {report.duplicateActorCount === 0 ? (
            <p role="status">कोई duplicate approver/payment-recorder batch नहीं मिला।</p>
          ) : (
            <>
              <p role="alert">Legacy records की manual review और remediation आवश्यक है।</p>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 540 }}>
                  <thead><tr>
                    <th align="left" style={{ padding: 9, borderBottom: "1px solid #ddd" }}>Batch</th>
                    <th align="left" style={{ padding: 9, borderBottom: "1px solid #ddd" }}>Violations</th>
                    <th align="left" style={{ padding: 9, borderBottom: "1px solid #ddd" }}>Status</th>
                    <th align="left" style={{ padding: 9, borderBottom: "1px solid #ddd" }}>Created</th>
                  </tr></thead>
                  <tbody>{report.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>{item.batchNumber}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>{item.violationTypes.map((type) => ({ preparer_approver: "Preparer = approver", preparer_payment_recorder: "Preparer = payment recorder", approver_payment_recorder: "Approver = payment recorder" }[type] ?? type)).join(", ")}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>{item.status}</td>
                      <td style={{ padding: 9, borderBottom: "1px solid #eee" }}>{new Date(item.createdAt).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {report.itemsTruncated && <p>केवल नवीनतम 100 batches दिखाए गए हैं; total count ऊपर दिया गया है।</p>}
            </>
          )}
        </section>
      )}
    </main>
  );
}
