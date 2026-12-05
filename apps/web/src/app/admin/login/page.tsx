"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username,setUsername] = useState("Admin");
  const [password,setPassword] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch(`${API}/admin/auth/login`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({username,password}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "लॉगिन नहीं हो पाया।");
      sessionStorage.setItem("kpfj_admin_token",data.accessToken);
      sessionStorage.setItem("kpfj_admin_user",JSON.stringify(data.user));
      router.replace(data.mustChangePassword ? "/admin/change-password" : "/admin");
    } catch (e) { setError(e instanceof Error ? e.message : "कनेक्शन में समस्या है।"); }
    finally { setBusy(false); }
  }

  return <main className="admin-auth-page">
    <section className="admin-auth-card">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>ADMINISTRATION</small></span></a>
      <p className="admin-eyebrow">सुरक्षित प्रशासन क्षेत्र</p>
      <h1>Admin Login</h1>
      <p className="admin-muted">अपने अधिकृत अकाउंट से साइन इन करें।</p>
      <form onSubmit={submit} className="admin-form">
        <label>Username<input autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required /></label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? "जाँच हो रही है…" : "सुरक्षित लॉगिन करें"}</button>
      </form>
      <p className="admin-footnote">यह प्रशासनिक लॉगिन है। अकाउंट केवल अधिकृत Super Admin द्वारा बनाया जाता है।</p>
      <a className="back-home" href="/">← मुख्य वेबसाइट पर जाएँ</a>
    </section>
  </main>;
}
