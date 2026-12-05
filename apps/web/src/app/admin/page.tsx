"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API=process.env.NEXT_PUBLIC_API_BASE_URL??"http://localhost:4000/api/v1";
type AdminUser={id:string;username:string;display_name:string;status:string;roles:string[];created_at:string};
const roleLabels:Record<string,string>={admin:"Administrator",support:"Support",finance:"Finance",reviewer:"Verification Reviewer",super_admin:"Super Admin"};

export default function AdminDashboardPage(){
  const router=useRouter();
  const [user,setUser]=useState<{username:string;displayName:string;roles:string[]}|null>(null);
  const [users,setUsers]=useState<AdminUser[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [creating,setCreating]=useState(false);
  const [username,setUsername]=useState("");
  const [displayName,setDisplayName]=useState("");
  const [password,setPassword]=useState("");
  const [role,setRole]=useState("admin");
  const [notice,setNotice]=useState("");

  async function api(path:string,init:RequestInit={}) {
    const token=sessionStorage.getItem("kpfj_admin_token");
    if(!token){router.replace("/admin/login");throw new Error("कृपया दोबारा लॉगिन करें।");}
    const response=await fetch(`${API}${path}`,{...init,headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`,...(init.headers??{})}});
    const data=await response.json().catch(()=>({}));
    if(response.status===401){sessionStorage.removeItem("kpfj_admin_token");router.replace("/admin/login");}
    if(!response.ok)throw new Error(data.message??"अनुरोध पूरा नहीं हुआ।");
    return data;
  }
  async function load(){
    setLoading(true);setError("");
    try{
      const me=await api("/admin/auth/me");
      if(me.must_change_password){router.replace("/admin/change-password");return;}\n      setUser({username:me.username,displayName:me.display_name,roles:me.roles??[]});
      if((me.roles??[]).includes("super_admin"))setUsers(await api("/admin/auth/users"));
    }catch(e){setError(e instanceof Error?e.message:"डेटा लोड नहीं हुआ।");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  async function createUser(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");setCreating(true);
    try{
      await api("/admin/auth/users",{method:"POST",body:JSON.stringify({username,displayName,password,role})});
      setUsername("");setDisplayName("");setPassword("");setRole("admin");
      setNotice("नया Admin अकाउंट बन गया। पहले लॉगिन पर पासवर्ड बदलना अनिवार्य होगा।");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"अकाउंट नहीं बन सका।");}
    finally{setCreating(false);}
  }
  async function toggleStatus(target:AdminUser){
    setError("");setNotice("");
    try{
      await api(`/admin/auth/users/${target.id}/status`,{method:"PATCH",body:JSON.stringify({status:target.status==="active"?"suspended":"active"})});
      setNotice(`${target.username} अकाउंट की स्थिति अपडेट हो गई।`);await load();
    }catch(e){setError(e instanceof Error?e.message:"स्थिति नहीं बदली जा सकी।");}
  }
  function logout(){sessionStorage.removeItem("kpfj_admin_token");sessionStorage.removeItem("kpfj_admin_user");router.replace("/admin/login");}

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTROL PANEL</small></span></a>
      <div className="admin-side-label">WORKSPACE</div>
      <a className="admin-side-active" href="/admin">▦　Overview</a>
      <a href="#accounts">♙　Admin Accounts</a>
      <a href="/admin">◈　Website Themes <small>अगला चरण</small></a>
      <a href="/admin">☷　Feature Management <small>अगला चरण</small></a>
      <a href="/admin">▤　Website Content <small>अगला चरण</small></a>
      <div className="admin-sidebar-bottom"><span>Independent project</span><strong>Karma Phal Jyotish</strong><small>Phase 1 · Development</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">SUPER ADMINISTRATION</span><h1>नमस्कार{user?.displayName?`, ${user.displayName}`:""}</h1></div><div className="admin-top-actions"><span className="admin-role-pill">{user?.roles?.[0]??"Admin"}</span><button className="admin-ghost" onClick={logout}>Logout</button></div></header>
      {error&&<p className="admin-error admin-alert">{error}</p>}{notice&&<p className="admin-success">{notice}</p>}
      {loading?<p className="admin-muted">Dashboard लोड हो रहा है…</p>:<>
        <div className="admin-welcome"><div><span className="admin-eyebrow">CONTROL CENTRE</span><h2>आपकी वेबसाइट, आपका नियंत्रण।</h2><p>एक ही कंटेंट और डेटा पर तीन Themes, सुविधाएँ और प्रशासनिक अकाउंट नियंत्रित करें।</p></div><span className="admin-welcome-symbol">ॐ</span></div>
        <div className="admin-stat-grid">
          <article><span>Active Theme</span><strong>Hybrid</strong><small>Premium + Modern</small></article>
          <article><span>Available Themes</span><strong>03</strong><small>एक ही वेबसाइट, तीन रूप</small></article>
          <article><span>Admin Accounts</span><strong>{users.length||"—"}</strong><small>अधिकृत उपयोगकर्ता</small></article>
          <article><span>Project Status</span><strong>Development</strong><small>अभी LIVE नहीं</small></article>
        </div>
        {user?.roles?.includes("super_admin")&&<section className="admin-panel" id="accounts">
          <div className="admin-panel-heading"><div><span className="admin-eyebrow">ACCESS CONTROL</span><h2>Admin & Staff Accounts</h2><p>हर व्यक्ति के लिए अलग अकाउंट और सीमित भूमिका रखें।</p></div><span className="admin-role-pill">Super Admin only</span></div>
          <form className="admin-create-grid" onSubmit={createUser}>
            <label>Username<input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={40} pattern="[A-Za-z0-9._-]+" required /></label>
            <label>Display Name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} minLength={2} maxLength={100} required /></label>
            <label>Temporary Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required /></label>
            <label>Role<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Administrator</option><option value="support">Support</option><option value="finance">Finance</option><option value="reviewer">Verification Reviewer</option></select></label>
            <button disabled={creating}>{creating?"बन रहा है…":"＋ नया अकाउंट बनाएँ"}</button>
          </form>
          <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>
            {users.map(item=><tr key={item.id}><td><strong>{item.display_name}</strong><small>@{item.username}</small></td><td>{item.roles.map(r=>roleLabels[r]??r).join(", ")}</td><td><span className={item.status==="active"?"status-active":"status-suspended"}>{item.status}</span></td><td>{item.roles.includes("super_admin")?<span>Protected</span>:<button className="admin-table-action" onClick={()=>void toggleStatus(item)}>{item.status==="active"?"Suspend":"Activate"}</button>}</td></tr>)}
            {!users.length&&<tr><td colSpan={4}>अभी कोई अतिरिक्त Admin अकाउंट नहीं है।</td></tr>}
          </tbody></table></div>
        </section>}
        <section className="admin-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">NEXT MODULES</span><h2>Website Management</h2><p>अगले चरण में इन नियंत्रणों को वास्तविक API और Database से जोड़ेंगे।</p></div></div><div className="admin-module-grid"><article><b>◈</b><strong>Theme Settings</strong><span>Traditional · Modern · Hybrid</span></article><article><b>☷</b><strong>Feature Controls</strong><span>Show · Hide · Enable · Disable</span></article><article><b>▤</b><strong>CMS & Navigation</strong><span>Pages · Sections · Menus · Media</span></article></div></section>
      </>}
    </section>
  </main>;
}
