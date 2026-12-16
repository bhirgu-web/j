"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API="/api/admin";
type AdminUser={id:string;username:string;display_name:string;status:string;roles:string[];created_at:string};
type ThemeRow={code:string;name:string;description:string;is_available:boolean;is_active:boolean};
type FeatureRow={feature_key:string;name:string;description:string;is_enabled:boolean;is_visible:boolean;sort_order:number};
type CmsPage={id:string;slug:string;status:string;translations:{locale:string;title:string}[]};
type CoinPackage={id:string;code:string;displayName:string;description:string|null;coinAmount:number;pricePaise:number;priceRupees:number;isActive:boolean};
type CoinRate={id:string;serviceId:string;panditProfileId:string|null;consultationMode:"video"|"audio"|"chat";billingUnit:string;coinsPerUnit:number;minimumStartBalanceCoins:number;warningBeforeEndSeconds:number;isActive:boolean};
type RateOptions={services:{id:string;name:string;slug:string;isPublished:boolean}[];pandits:{id:string;publicName:string;status:string}[]};
const roleLabels:Record<string,string>={admin:"Administrator",support:"Support",finance:"Finance",reviewer:"Verification Reviewer",super_admin:"Super Admin"};

export default function AdminDashboardPage(){
  const router=useRouter();
  const [user,setUser]=useState<{username:string;displayName:string;roles:string[]}|null>(null);
  const [users,setUsers]=useState<AdminUser[]>([]);
  const [themes,setThemes]=useState<ThemeRow[]>([]);
  const [features,setFeatures]=useState<FeatureRow[]>([]);
  const [pages,setPages]=useState<CmsPage[]>([]);
  const [coinPackages,setCoinPackages]=useState<CoinPackage[]>([]);
  const [packageCode,setPackageCode]=useState("");
  const [packageName,setPackageName]=useState("");
  const [packageDescription,setPackageDescription]=useState("");
  const [packageCoins,setPackageCoins]=useState("100");
  const [packagePrice,setPackagePrice]=useState("");
  const [packageActive,setPackageActive]=useState(false);
  const [editingPackageId,setEditingPackageId]=useState("");
  const [coinRates,setCoinRates]=useState<CoinRate[]>([]);
  const [rateOptions,setRateOptions]=useState<RateOptions>({services:[],pandits:[]});
  const [editingRateId,setEditingRateId]=useState("");
  const [rateServiceId,setRateServiceId]=useState("");
  const [ratePanditId,setRatePanditId]=useState("");
  const [rateMode,setRateMode]=useState<"video"|"audio"|"chat">("video");
  const [rateBillingUnit,setRateBillingUnit]=useState("");
  const [rateCoins,setRateCoins]=useState("");
  const [rateMinimum,setRateMinimum]=useState("");
  const [rateActive,setRateActive]=useState(false);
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
      if(roles.some(role=>["super_admin","admin","finance"].includes(role))){
        const [packages,rates,options]=await Promise.all([api("/coin-packages"),api("/consultation-coin-rates"),api("/consultation-coin-rates/options")]);
        setCoinPackages(packages);setCoinRates(rates);setRateOptions(options);
      }
    }catch(e){setError(e instanceof Error?e.message:"डेटा लोड नहीं हुआ।");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);
  function resetPackageForm(){setEditingPackageId("");setPackageCode("");setPackageName("");setPackageDescription("");setPackageCoins("100");setPackagePrice("");setPackageActive(false);}
  function editCoinPackage(item:CoinPackage){setEditingPackageId(item.id);setPackageCode(item.code);setPackageName(item.displayName);setPackageDescription(item.description??"");setPackageCoins(String(item.coinAmount));setPackagePrice(item.priceRupees.toFixed(2));setPackageActive(item.isActive);}
  async function saveCoinPackage(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");setSavingKey("coin-package");
    const price=Number(packagePrice);
    try{
      if(!Number.isSafeInteger(Number(packageCoins))||Number(packageCoins)<=0||!Number.isFinite(price)||price<=0)throw new Error("Coins और INR कीमत सही भरें।");
      const body={...(editingPackageId?{}:{code:packageCode}),displayName:packageName,description:packageDescription,coinAmount:Number(packageCoins),pricePaise:Math.round(price*100),...(editingPackageId?{}:{isActive:packageActive})};
      await api(editingPackageId?"/coin-packages/"+editingPackageId:"/coin-packages",{method:editingPackageId?"PATCH":"POST",body:JSON.stringify(body)});
      setNotice(editingPackageId?"Coin package अपडेट हो गया।":"Coin package बन गया।");resetPackageForm();setCoinPackages(await api("/coin-packages"));
    }catch(e){setError(e instanceof Error?e.message:"Coin package सेव नहीं हुआ।");}
    finally{setSavingKey("");}
  }
  async function toggleCoinPackage(item:CoinPackage){
    setError("");setNotice("");setSavingKey(item.id);
    try{await api("/coin-packages/"+item.id,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});setCoinPackages(await api("/coin-packages"));setNotice(item.isActive?"Package inactive कर दिया गया।":"Package active कर दिया गया।");}
    catch(e){setError(e instanceof Error?e.message:"Package status अपडेट नहीं हुआ।");}
    finally{setSavingKey("");}
  }
  function resetRateForm(){setEditingRateId("");setRateServiceId("");setRatePanditId("");setRateMode("video");setRateBillingUnit("");setRateCoins("");setRateMinimum("");setRateActive(false);}
  function editCoinRate(item:CoinRate){setEditingRateId(item.id);setRateServiceId(item.serviceId);setRatePanditId(item.panditProfileId??"");setRateMode(item.consultationMode);setRateBillingUnit(item.billingUnit);setRateCoins(String(item.coinsPerUnit));setRateMinimum(String(item.minimumStartBalanceCoins));setRateActive(item.isActive);}
  async function saveCoinRate(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");setSavingKey("coin-rate");
    try{
      if(!rateServiceId)throw new Error("कृपया सेवा चुनें।");
      if(!/^[a-z][a-z0-9_]{1,39}$/.test(rateBillingUnit.trim()))throw new Error("Billing Unit में lowercase identifier लिखें, जैसे per_minute।");
      if(!Number.isSafeInteger(Number(rateCoins))||Number(rateCoins)<=0||!Number.isSafeInteger(Number(rateMinimum))||Number(rateMinimum)<=0)throw new Error("Coins और Minimum Balance positive whole numbers होने चाहिए।");
      const body={serviceId:rateServiceId,panditProfileId:ratePanditId||null,consultationMode:rateMode,billingUnit:rateBillingUnit.trim(),coinsPerUnit:Number(rateCoins),minimumStartBalanceCoins:Number(rateMinimum),...(editingRateId?{}:{isActive:rateActive})};
      await api(editingRateId?"/consultation-coin-rates/"+editingRateId:"/consultation-coin-rates",{method:editingRateId?"PATCH":"POST",body:JSON.stringify(body)});
      setNotice(editingRateId?"Consultation rate अपडेट हो गया।":"Consultation rate बन गया।");resetRateForm();setCoinRates(await api("/consultation-coin-rates"));
    }catch(e){setError(e instanceof Error?e.message:"Consultation rate सेव नहीं हुआ।");}
    finally{setSavingKey("");}
  }
  async function toggleCoinRate(item:CoinRate){
    setError("");setNotice("");setSavingKey(item.id);
    try{await api("/consultation-coin-rates/"+item.id,{method:"PATCH",body:JSON.stringify({isActive:!item.isActive})});setCoinRates(await api("/consultation-coin-rates"));setNotice(item.isActive?"Rate inactive कर दिया गया।":"Rate active कर दिया गया।");}
    catch(e){setError(e instanceof Error?e.message:"Rate status अपडेट नहीं हुआ।");}
    finally{setSavingKey("");}
  }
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
      <a href="/pandits">♙　Pandit Verification</a>
      {user?.roles?.some(role=>["admin","super_admin"].includes(role))&&<a href="/locations/birth">⌖　Birth Place Review</a>}
      <a href="#accounts">♙　Staff Accounts</a>
      <a href="#themes">◈　Website Themes</a>
      <a href="#features">☷　Feature Management</a>
      <a href="/cms">▤　Website Content</a>
      <a href="/inr-wallet">₹　INR Wallet</a>
      <a href="/consultation-rates">◷　INR Consultation Pricing</a>
      <a href="/professional-finance">₹　Professional Finance</a>
      <a href="/exceptional-refunds">₹　Exceptional Refund Claims</a>
      <a href="/research/ephemeris">◉　Ephemeris Research</a>
      <div className="admin-sidebar-bottom"><span>Independent project</span><strong>Karma Phal Jyotish</strong><small>Phase 1 · Development</small></div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">ADMINISTRATION</span><h1>नमस्कार{user?.displayName?`, ${user.displayName}`:""}</h1></div><div className="admin-top-actions"><span className="admin-role-pill">{user?.roles?.[0]??"Admin"}</span>{user?.roles?.some(role=>["super_admin","admin","finance"].includes(role))&&<><a className="admin-ghost" href="/professional-finance">Professional Finance</a><a className="admin-ghost" href="/finance">Pandit Finance</a><a className="admin-ghost" href="/inr-wallet">INR Wallet</a><a className="admin-ghost" href="/consultation-rates">Consultation Pricing</a></>}<button className="admin-ghost" onClick={logout}>Logout</button></div></header>
      {error&&<p className="admin-error admin-alert">{error}</p>}{notice&&<p className="admin-success">{notice}</p>}
      {loading?<p className="admin-muted">Dashboard लोड हो रहा है…</p>:<>
        <div className="admin-welcome"><div><span className="admin-eyebrow">CONTROL CENTRE</span><h2>आपकी वेबसाइट, आपका नियंत्रण।</h2><p>एक ही कंटेंट और डेटा पर तीन Themes, सुविधाएँ और प्रशासनिक अकाउंट नियंत्रित करें।</p></div><span className="admin-welcome-symbol">ॐ</span></div>
        <div className="admin-stat-grid">
          <article><span>Active Theme</span><strong>{themes.find(t=>t.is_active)?.name??"—"}</strong><small>Shared website appearance</small></article>
          <article><span>Available Themes</span><strong>{String(themes.length).padStart(2,"0")}</strong><small>एक ही वेबसाइट, तीन रूप</small></article>
          <article><span>Admin Accounts</span><strong>{users.length}</strong><small>अधिकृत उपयोगकर्ता</small></article>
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
        {user?.roles?.some(role=>["super_admin","admin","finance"].includes(role))&&<section className="admin-panel" id="coin-packages">
          <div className="admin-panel-heading"><div><span className="admin-eyebrow">CONSULTATION WALLET</span><h2>Coin Package Management</h2><p>Recharge packages, INR prices और availability नियंत्रित करें। Coins केवल consultation wallet के लिए हैं।</p></div><span className="admin-role-pill">Finance controlled</span></div>
          <form className="admin-coin-form" onSubmit={saveCoinPackage}>
            <label>Package Code<input value={packageCode} onChange={e=>setPackageCode(e.target.value)} placeholder="starter-100" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={60} disabled={!!editingPackageId} required={!editingPackageId}/></label>
            <label>Package Name<input value={packageName} onChange={e=>setPackageName(e.target.value)} placeholder="Starter Pack" maxLength={100} required/></label>
            <label>Coins<input type="number" min="1" step="1" value={packageCoins} onChange={e=>setPackageCoins(e.target.value)} required/></label>
            <label>Price (INR)<input type="number" min="0.01" step="0.01" value={packagePrice} onChange={e=>setPackagePrice(e.target.value)} placeholder="Enter price" required/></label>
            <label className="admin-coin-description">Description (optional)<input value={packageDescription} onChange={e=>setPackageDescription(e.target.value)} maxLength={500}/></label>
            {!editingPackageId&&<label className="admin-coin-active"><input type="checkbox" checked={packageActive} onChange={e=>setPackageActive(e.target.checked)}/> Create as active</label>}
            <div className="admin-coin-form-actions"><button disabled={savingKey==="coin-package"}>{savingKey==="coin-package"?"Saving…":editingPackageId?"Save Changes":"＋ Create Package"}</button>{editingPackageId&&<button type="button" className="admin-coin-cancel" onClick={resetPackageForm}>Cancel</button>}</div>
          </form>
          <div className="admin-coin-list">{coinPackages.map(item=><article key={item.id}>
            <div><strong>{item.displayName}</strong><small>{item.code} · {item.coinAmount.toLocaleString("en-IN")} Coins · ₹{item.priceRupees.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</small>{item.description&&<small>{item.description}</small>}</div>
            <span className={item.isActive?"status-active":"status-suspended"}>{item.isActive?"Active":"Inactive"}</span>
            <div className="admin-coin-actions"><button className="admin-table-action" onClick={()=>editCoinPackage(item)}>Edit</button><button className="admin-table-action" disabled={savingKey===item.id} onClick={()=>void toggleCoinPackage(item)}>{item.isActive?"Deactivate":"Activate"}</button></div>
          </article>)}{!coinPackages.length&&<p className="admin-muted">अभी कोई recharge package नहीं बना है। पहले ऊपर package बनाएं।</p>}</div>
          <p className="admin-coin-footnote">Package price या coin amount बदलने से पहले से बने recharge orders नहीं बदलेंगे। Inactive package से नए orders नहीं बनेंगे। कोई coin expiry या coin-to-INR conversion इस स्क्रीन से तय नहीं होता।</p>
        </section>}
        {user?.roles?.some(role=>["super_admin","admin","finance"].includes(role))&&<section className="admin-panel" id="consultation-rates">
          <div className="admin-panel-heading"><div><span className="admin-eyebrow">PANDIT CONSULTATION BILLING</span><h2>Consultation Coin Rates</h2><p>Service, Pandit और Video / Audio / Chat के अनुसार coins rate तय करें।</p></div><span className="admin-role-pill">Finance controlled</span></div>
          <form className="admin-coin-form" onSubmit={saveCoinRate}>
            <label>Service<select value={rateServiceId} onChange={e=>setRateServiceId(e.target.value)} required><option value="">सेवा चुनें</option>{rateOptions.services.map(item=><option key={item.id} value={item.id}>{item.name}{item.isPublished?"":" (Draft)"}</option>)}</select></label>
            <label>Pandit (optional)<select value={ratePanditId} onChange={e=>setRatePanditId(e.target.value)}><option value="">सभी योग्य Pandits के लिए default</option>{rateOptions.pandits.map(item=><option key={item.id} value={item.id}>{item.publicName} · {item.status}</option>)}</select></label>
            <label>Consultation Mode<select value={rateMode} onChange={e=>setRateMode(e.target.value as "video"|"audio"|"chat")}><option value="video">Video Call</option><option value="audio">Voice / Audio Call</option><option value="chat">Chat / Message</option></select></label>
            <label>Billing Unit<input value={rateBillingUnit} onChange={e=>setRateBillingUnit(e.target.value)} placeholder="Admin defines unit" pattern="[a-z][a-z0-9_]{1,39}" maxLength={40} required/></label>
            <label>Coins per Unit<input type="number" min="1" step="1" value={rateCoins} onChange={e=>setRateCoins(e.target.value)} placeholder="Enter coins" required/></label>
            <label>Minimum Starting Balance (Coins)<input type="number" min="1" step="1" value={rateMinimum} onChange={e=>setRateMinimum(e.target.value)} placeholder="Enter minimum" required/></label>
            {!editingRateId&&<label className="admin-coin-active"><input type="checkbox" checked={rateActive} onChange={e=>setRateActive(e.target.checked)}/> Create as active</label>}
            <div className="admin-coin-form-actions"><button disabled={savingKey==="coin-rate"}>{savingKey==="coin-rate"?"Saving…":editingRateId?"Save Rate Changes":"＋ Create Rate"}</button>{editingRateId&&<button type="button" className="admin-coin-cancel" onClick={resetRateForm}>Cancel</button>}</div>
          </form>
          <div className="admin-coin-list">{coinRates.map(item=><article key={item.id}>
            <div><strong>{rateOptions.services.find(s=>s.id===item.serviceId)?.name??"Service"} · {item.consultationMode.toUpperCase()}</strong><small>{item.panditProfileId?(rateOptions.pandits.find(p=>p.id===item.panditProfileId)?.publicName??"Specific Pandit")+" · ":"Default rate · "}{item.coinsPerUnit} Coins / {item.billingUnit} · Minimum {item.minimumStartBalanceCoins} Coins · Warning {item.warningBeforeEndSeconds}s</small></div>
            <span className={item.isActive?"status-active":"status-suspended"}>{item.isActive?"Active":"Inactive"}</span>
            <div className="admin-coin-actions"><button className="admin-table-action" onClick={()=>editCoinRate(item)}>Edit</button><button className="admin-table-action" disabled={savingKey===item.id} onClick={()=>void toggleCoinRate(item)}>{item.isActive?"Deactivate":"Activate"}</button></div>
          </article>)}{!coinRates.length&&<p className="admin-muted">अभी कोई consultation rate configured नहीं है। पहले service और rate चुनें।</p>}</div>
          <p className="admin-coin-footnote">60-second warning database rule से fixed है। Rate configuration अभी केवल pricing settings है; actual live call/chat billing, countdown, transport disconnect और zero-balance auto-stop अलग integration में बाकी हैं।</p>
        </section>}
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
