"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API="/api/admin";
type AdminUser={id:string;username:string;display_name:string;status:string;roles:string[];created_at:string};
type ThemeRow={code:string;name:string;description:string;is_available:boolean;is_active:boolean};
type FeatureRow={feature_key:string;name:string;description:string;is_enabled:boolean;is_visible:boolean;sort_order:number};
type CmsPage={id:string;slug:string;status:string;translations:{locale:string;title:string}[]};
const roleLabels:Record<string,string>={admin:"Administrator",support:"Support",finance:"Finance",reviewer:"Verification Reviewer",super_admin:"Super Admin"};

export default function AdminDashboardPage(){
  const router=useRouter();
  const [user,setUser]=useState<{username:string;displayName:string;roles:string[]}|null>(null);
  const [users,setUsers]=useState<AdminUser[]>([]);
  const [themes,setThemes]=useState<ThemeRow[]>([]);
  const [features,setFeatures]=useState<FeatureRow[]>([]);
  const [pages,setPages]=useState<CmsPage[]>([]);
  const [pageSlug,setPageSlug]=useState("");
  const [pageTitleHi,setPageTitleHi]=useState("");
  const [pageTitleEn,setPageTitleEn]=useState("");
  const [pageDescriptionHi,setPageDescriptionHi]=useState("");
  const [pageStatus,setPageStatus]=useState("draft");
  const [savingKey,setSavingKey]=useState("");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [creating,setCreating]=useState(false);
  const [username,setUsername]=useState("");
  const [displayName,setDisplayName]=useState("");
  const [password,setPassword]=useState("");
  const [role,setRole]=useState("admin");
  const [notice,setNotice]=useState("");

  async function api(path:string,init:RequestInit={}) {
    const response=await fetch(`${API}${path}`,{...init,headers:{"Content-Type":"application/json",...(init.headers??{})}});
    const data=await response.json().catch(()=>({}));
    if(response.status===401){router.replace("/login");}
    if(!response.ok)throw new Error(data.message??"अनुरोध पूरा नहीं हुआ।");
    return data;
  }
  async function load(){
    setLoading(true);setError("");
    try{
      const me=await api("/auth/me");
      if(me.must_change_password){router.replace("/change-password");return;}
      setUser({username:me.username,displayName:me.display_name,roles:me.roles??[]});
      const roles: string[]=me.roles??[];
      if(roles.includes("super_admin"))setUsers(await api("/auth/users"));
      if(roles.includes("super_admin")||roles.includes("admin")){
        const [themeRows,featureRows,pageRows]=await Promise.all([api("/website/themes"),api("/website/features"),api("/website/pages")]);
        setThemes(themeRows);setFeatures(featureRows);setPages(pageRows);
      }
    }catch(e){setError(e instanceof Error?e.message:"डेटा लोड नहीं हुआ।");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  async function activateTheme(themeCode:string){
    setError("");setNotice("");setSavingKey("theme");
    try{await api("/website/themes/active",{method:"PATCH",body:JSON.stringify({themeCode})});setNotice("वेबसाइट की सक्रिय Theme अपडेट हो गई।");await load();}
    catch(e){setError(e instanceof Error?e.message:"Theme अपडेट नहीं हुई।");}
    finally{setSavingKey("");}
  }
  async function updateFeature(feature:FeatureRow,field:"isEnabled"|"isVisible",value:boolean){
    setError("");setNotice("");setSavingKey(feature.feature_key);
    try{
      const updated=await api(`/website/features/${feature.feature_key}`,{method:"PATCH",body:JSON.stringify({[field]:value})});
      setFeatures(current=>current.map(item=>item.feature_key===feature.feature_key?updated:item));
      setNotice(`${feature.name} की सेटिंग अपडेट हो गई।`);
    }catch(e){setError(e instanceof Error?e.message:"Feature सेटिंग अपडेट नहीं हुई।");}
    finally{setSavingKey("");}
  }
  async function createPage(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");setSavingKey("cms");
    try{
      await api("/website/pages",{method:"POST",body:JSON.stringify({slug:pageSlug,titleHi:pageTitleHi,descriptionHi:pageDescriptionHi,titleEn:pageTitleEn,status:pageStatus})});
      setPageSlug("");setPageTitleHi("");setPageTitleEn("");setPageDescriptionHi("");setPageStatus("draft");
      setNotice("CMS पेज सेव हो गया।");await load();
    }catch(e){setError(e instanceof Error?e.message:"CMS पेज सेव नहीं हुआ।");}
    finally{setSavingKey("");}
  }
  async function togglePageStatus(page:CmsPage){
    setError("");setNotice("");setSavingKey(page.id);
    try{
      const status=page.status==="published"?"draft":"published";
      await api(`/website/pages/${page.id}`,{method:"PATCH",body:JSON.stringify({status})});
      setNotice(`पेज की स्थिति ${status} कर दी गई।`);await load();
    }catch(e){setError(e instanceof Error?e.message:"पेज की स्थिति अपडेट नहीं हुई।");}
    finally{setSavingKey("");}
  }
  async function createUser(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");setCreating(true);
    try{
      await api("/auth/users",{method:"POST",body:JSON.stringify({username,displayName,password,role})});
      setUsername("");setDisplayName("");setPassword("");setRole("admin");
      setNotice("नया Admin अकाउंट बन गया। पहले लॉगिन पर पासवर्ड बदलना अनिवार्य होगा।");
      await load();
    }catch(e){setError(e instanceof Error?e.message:"अकाउंट नहीं बन सका।");}
    finally{setCreating(false);}
  }
  async function toggleStatus(target:AdminUser){
    setError("");setNotice("");
    try{
      await api(`/auth/users/${target.id}/status`,{method:"PATCH",body:JSON.stringify({status:target.status==="active"?"suspended":"active"})});
      setNotice(`${target.username} अकाउंट की स्थिति अपडेट हो गई।`);await load();
    }catch(e){setError(e instanceof Error?e.message:"स्थिति नहीं बदली जा सकी।");}
  }
  async function logout(){await fetch("/api/admin/logout",{method:"POST"});router.replace("/login");}

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTROL PANEL</small></span></a>
      <div className="admin-side-label">WORKSPACE</div>
      <a className="admin-side-active" href="/">▦　Overview</a>
      <a href="#accounts">♙　Admin & Staff Accounts</a>
      <a href="/professional-finance">₹　Professional Finance</a>
      <a href="/exceptional-refunds">₹　Exceptional Refund Review</a>
      <a href="#themes">◈　Website Themes</a>
      <a href="#features">☷　Feature Management</a>
      <a href="#cms">▤　Website Content</a>
      <a href="/research/ephemeris">◉　Ephemeris Research Lab</a>
      <div className="admin-sidebar-bottom"><span>Independent project</span><strong>Karma Phal Jyotish</strong><small>Phase 1 · Development</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">SUPER ADMINISTRATION</span><h1>नमस्कार{user?.displayName?`, ${user.displayName}`:""}</h1></div><div className="admin-top-actions"><span className="admin-role-pill">{user?.roles?.[0]??"Admin"}</span><button className="admin-ghost" onClick={logout}>Logout</button></div></header>
      {error&&<p className="admin-error admin-alert">{error}</p>}{notice&&<p className="admin-success">{notice}</p>}
      {loading?<p className="admin-muted">Dashboard लोड हो रहा है…</p>:<>
        <div className="admin-welcome"><div><span className="admin-eyebrow">CONTROL CENTRE</span><h2>आपकी वेबसाइट, आपका नियंत्रण।</h2><p>एक ही कंटेंट और डेटा पर तीन Themes, सुविधाएँ और प्रशासनिक अकाउंट नियंत्रित करें।</p></div><span className="admin-welcome-symbol">ॐ</span></div>
        <div className="admin-stat-grid">
          <article><span>Active Theme</span><strong>{themes.find(t=>t.is_active)?.name??"—"}</strong><small>Shared website appearance</small></article>
          <article><span>Available Themes</span><strong>{String(themes.length).padStart(2,"0")}</strong><small>एक ही वेबसाइट, तीन रूप</small></article>
          <article><span>Admin & Staff Accounts</span><strong>{users.length}</strong><small>अधिकृत उपयोगकर्ता</small></article>
          <article><span>Project Status</span><strong>Development</strong><small>अभी LIVE नहीं</small></article>
        </div>
        {(user?.roles?.includes("super_admin")||user?.roles?.includes("admin"))&&<>
          <section className="admin-panel" id="cms">
            <div className="admin-panel-heading"><div><span className="admin-eyebrow">CONTENT MANAGEMENT</span><h2>Website Pages (CMS)</h2><p>Hindi-first pages बनाएँ; English translation वैकल्पिक है। Publishing के लिए Hindi title जरूरी है।</p></div></div>
            <form className="admin-cms-form" onSubmit={createPage}>
              <label>Page URL Slug<input value={pageSlug} onChange={e=>setPageSlug(e.target.value)} placeholder="about-us" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} required /></label>
              <label>Hindi Page Title<input value={pageTitleHi} onChange={e=>setPageTitleHi(e.target.value)} maxLength={180} required /></label>
              <label>English Page Title (optional)<input value={pageTitleEn} onChange={e=>setPageTitleEn(e.target.value)} maxLength={180} /></label>
              <label>Hindi Description<textarea value={pageDescriptionHi} onChange={e=>setPageDescriptionHi(e.target.value)} rows={2}/></label>
              <label>Initial Status<select value={pageStatus} onChange={e=>setPageStatus(e.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select></label>
              <button disabled={savingKey==="cms"}>{savingKey==="cms"?"Saving…":"＋ Create CMS Page"}</button>
            </form>
            <div className="admin-cms-list">
              {pages.map(page=><article key={page.id}>
                <div><strong>{page.translations.find(t=>t.locale==="hi")?.title??page.translations[0]?.title??page.slug}</strong><small>/{page.slug} · {page.translations.map(t=>t.locale.toUpperCase()).join(" / ")}</small></div>
                <span className={page.status==="published"?"status-active":"status-suspended"}>{page.status}</span>
                <button className="admin-table-action" disabled={savingKey===page.id} onClick={()=>void togglePageStatus(page)}>{page.status==="published"?"Move to Draft":"Publish"}</button>
              </article>)}
              {!pages.length&&<p className="admin-muted">अभी कोई CMS page नहीं है। ऊपर से पहला पेज बनाएँ।</p>}
            </div>
          </section>
          <section className="admin-panel" id="themes">
            <div className="admin-panel-heading"><div><span className="admin-eyebrow">WEBSITE APPEARANCE</span><h2>Theme Settings</h2><p>तीनों Themes एक ही वेबसाइट और कंटेंट पर काम करती हैं।</p></div><span className="admin-role-pill">One active theme</span></div>
            <div className="admin-theme-grid">
              {themes.map(theme=><article className={theme.is_active?"admin-theme-card active":"admin-theme-card"} key={theme.code}>
                <div className={`admin-theme-preview theme-preview-${theme.code}`}><span>ॐ</span><i/><i/><i/></div>
                <div className="admin-theme-card-copy"><strong>{theme.name}</strong><small>{theme.description}</small>
                  {theme.is_active?<span className="theme-active-label">● Active theme</span>:<button className="admin-table-action" disabled={savingKey==="theme"||!theme.is_available} onClick={()=>void activateTheme(theme.code)}>{savingKey==="theme"?"Saving…":"Activate theme"}</button>}
                </div>
              </article>)}
            </div>
          </section>
          <section className="admin-panel" id="features">
            <div className="admin-panel-heading"><div><span className="admin-eyebrow">FEATURE MANAGEMENT</span><h2>Website Features</h2><p>Enable/Disable सुविधा की उपलब्धता नियंत्रित करता है। Show/Hide सार्वजनिक वेबसाइट पर दृश्यता नियंत्रित करता है।</p></div></div>
            <div className="admin-feature-list">
              {features.map(feature=><article className="admin-feature-row" key={feature.feature_key}>
                <div className="admin-feature-info"><strong>{feature.name}</strong><small>{feature.description}</small><code>{feature.feature_key}</code></div>
                <label className="admin-switch"><input type="checkbox" checked={feature.is_enabled} disabled={savingKey===feature.feature_key} onChange={e=>void updateFeature(feature,"isEnabled",e.target.checked)}/><span>Enabled</span></label>
                <label className="admin-switch"><input type="checkbox" checked={feature.is_visible} disabled={savingKey===feature.feature_key} onChange={e=>void updateFeature(feature,"isVisible",e.target.checked)}/><span>Visible</span></label>
              </article>)}
              {!features.length&&<p className="admin-muted">Feature सूची उपलब्ध नहीं है। Database migrations लागू होने के बाद सूची दिखाई देगी।</p>}
            </div>
          </section>
        </>}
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
