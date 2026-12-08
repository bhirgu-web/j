"use client";
import { FormEvent, useEffect, useState } from "react";

type Source = { code:string; name:string; versions:string[]; status:string; liveCalculation:boolean; liveObservation?:boolean; url:string };
type IndianImport = {id:string;edition:string;sourcePage:number;sourceTable:string;sourceExcerpt:string;sourceExcerptSha256:string;epochJulianDate:number;timeScale:string;frame:string;referenceEpoch:string;longitudeType:string;planets:Record<string,number>;status:string};
type Comparison = { id:string; epochJulianDate:number; timeScale:string; coordinateOrigin:string; placeLabel:string; indianSourcePage:string|null; indianSourceTable:string|null; frame:string; referenceEpoch:string; jplVersion:string; indianVersion:string; differences:Record<string,{absoluteDifferenceDegrees:number;signedDifferenceDegrees:number}>; createdAt:string };
const sample = "[]";
export default function EphemerisResearchPage(){
 const [sources,setSources]=useState<Source[]>([]),[rows,setRows]=useState<Comparison[]>([]),[indianImports,setIndianImports]=useState<IndianImport[]>([]),[indianImportId,setIndianImportId]=useState("");
 const [jd,setJd]=useState("2461041.5"),[timeScale,setTimeScale]=useState("TT"),[origin,setOrigin]=useState("geocentric");
 const [frame,setFrame]=useState("tropical"),[referenceEpoch,setReferenceEpoch]=useState("J2000.5"),[longitudeType,setLongitudeType]=useState("apparent"),[ayanamsha,setAyanamsha]=useState("Lahiri"),[placeId,setPlaceId]=useState("");
 const [jplVersion,setJplVersion]=useState("JPL_HORIZONS_CURRENT"),[indianVersion,setIndianVersion]=useState("IAE-2027"),[observations,setObservations]=useState(sample),[notes,setNotes]=useState("");
 const [busy,setBusy]=useState(false),[jplBusy,setJplBusy]=useState(false),[locationQuery,setLocationQuery]=useState(""),[locations,setLocations]=useState<Array<{id:string;displayLabel:string}>>([]),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){
  const [s,r,i]=await Promise.all([fetch("/api/pandit/research/ephemeris/sources",{cache:"no-store"}),fetch("/api/pandit/research/ephemeris/comparisons",{cache:"no-store"}),fetch("/api/pandit/research/ephemeris/indian-imports",{cache:"no-store"})]);
  if(s.status===401||r.status===401||i.status===401){window.location.href="/login";return;}
  const sd=await s.json(),rd=await r.json(),id=await i.json();if(!s.ok||!r.ok||!i.ok)throw new Error(sd.message??rd.message??id.message??"Research data load nahi hua.");
  setSources(sd.sources??[]);setRows(rd??[]);setIndianImports(id??[]);
 }
 useEffect(()=>{void load().catch(e=>setError(e instanceof Error?e.message:"लोड नहीं हुआ"));},[]);
 async function searchLocations(){
  setError("");
  try{const r=await fetch("/api/pandit/research/ephemeris/locations?q="+encodeURIComponent(locationQuery),{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.message??"Place search failed");setLocations(d??[]);if(!d?.length)setNotice("इस नाम का कोई verified place catalog में नहीं मिला।");}
  catch(e){setError(e instanceof Error?e.message:"Place search failed");}
 }
 async function fetchJpl(){
  setError("");setNotice("");setJplBusy(true);
  try{
   if(!placeId)throw new Error("पहले verified birth place चुनें।");
   const params=new URLSearchParams({epochJulianDate:jd,timeScale,coordinateOrigin:origin,locationReferenceId:placeId});
   const response=await fetch("/api/pandit/research/ephemeris/jpl-observation?"+params.toString(),{cache:"no-store"});
   const data=await response.json();if(!response.ok)throw new Error(data.message??"NASA/JPL data fetch nahi hua.");
   const current=JSON.parse(observations);
   const retained=Array.isArray(current)?current.filter((x:any)=>x.source!=="NASA_JPL"&&x.source!=="IMD_IAE"):[];
   const indianTemplate={source:"IMD_IAE",version:indianVersion,referenceUrl:"https://mausam.imd.gov.in/responsive/indianAstronomicalEphemeris.php",epochJulianDate:Number(jd),timeScale,coordinateOrigin:origin,locationReferenceId:placeId,frame:"tropical",referenceEpoch:"J2000.5",longitudeType:"apparent",sourcePage:null,sourceTable:"Part I — Time, Sun, Moon, Planets (enter exact table heading)",planets:{}};
   const next=[...retained,data.observation,indianTemplate];
   setObservations(JSON.stringify(next,null,2));setJplVersion("JPL_HORIZONS_CURRENT");setLongitudeType("apparent");setFrame("tropical");
   setNotice("JPL Horizons se "+data.planetCount+" planetary positions aa gayi hain. Ab IMD/PAC source observations add karein. "+data.provenance);
  }catch(e){setError(e instanceof Error?e.message:"JPL fetch failed");}
  finally{setJplBusy(false);}
 }
 async function submit(e:FormEvent){
  e.preventDefault();setError("");setNotice("");setBusy(true);
  try{
   const parsed=JSON.parse(observations);
   const response=await fetch("/api/pandit/research/ephemeris/compare",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    epochJulianDate:Number(jd),timeScale,coordinateOrigin:origin,frame,referenceEpoch,longitudeType,ayanamsha:frame==="sidereal"?ayanamsha:undefined,
    locationReferenceId:placeId,jplVersion,indianVersion,indianImportId:indianImportId||undefined,observations:parsed,notes
   })});
   const data=await response.json();if(!response.ok)throw new Error(data.message??"Comparison save nahi hua.");
   setNotice("Research comparison save ho gaya. यह input observations की तुलना है, live planetary calculation नहीं।");await load();
  }catch(e){setError(e instanceof Error?e.message:"Invalid research data");}
  finally{setBusy(false);}
 }
 return <main style={{maxWidth:1100,margin:"32px auto",padding:"0 18px",color:"#30243a"}}>
  <a href="/" style={{color:"#8b642e"}}>← Pandit Dashboard</a><p style={{letterSpacing:2,fontSize:11,color:"#987345",fontWeight:800}}>ASTROLOGY RESEARCH LAB</p>
  <h1>Ephemeris Comparison</h1><p>NASA/JPL और Indian Astronomical Ephemeris से प्राप्त observations का तुलनात्मक शोध।</p>
  <section style={{background:"#fff4dc",padding:16,borderRadius:12,margin:"18px 0"}}><strong>महत्वपूर्ण:</strong> JPL Horizons से live tropical apparent observations मिलेंगी। IMD/PAC IAE-2027 values को उसी तारीख, समय, स्थान और coordinate convention के प्रमाण सहित दर्ज करना जरूरी है। JPL live mode अभी sidereal conversion नहीं करता।</section>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:12,marginBottom:20}}>
   {sources.map(s=><article key={s.code} style={{background:"white",border:"1px solid #e7dfd4",borderRadius:12,padding:16}}><b>{s.name}</b><p>{s.code} · {s.status}</p><small>Live observation: {s.liveObservation?"Connected":"Not connected"} · Calculation engine: {s.liveCalculation?"Enabled":"Not enabled"} · {s.versions.join(", ")}</small><p><a href={s.url} target="_blank" rel="noreferrer">Official/reference source ↗</a></p></article>)}
  </div>
  <form onSubmit={submit} style={{background:"white",border:"1px solid #e7dfd4",borderRadius:14,padding:20,display:"grid",gap:12}}>
   <h2 style={{margin:0}}>New comparison</h2>
   <label>Epoch Julian Date (JD)<input required type="number" step="0.0000001" value={jd} onChange={e=>setJd(e.target.value)} style={field}/></label>
   <label>Time scale<select value={timeScale} onChange={e=>setTimeScale(e.target.value)} style={field}><option>UT</option><option>TT</option></select></label>
   <label>Birth place / research location<input value={locationQuery} onChange={e=>setLocationQuery(e.target.value)} placeholder="Search verified city, town or village" style={field}/></label>
   <button type="button" onClick={searchLocations} style={{...field,background:"#eee6d9"}}>Search verified places</button>
   <label>Selected verified place<select required value={placeId} onChange={e=>setPlaceId(e.target.value)} style={field}><option value="">Select a verified place</option>{locations.map(x=><option key={x.id} value={x.id}>{x.displayLabel}</option>)}</select></label>
   <label>Coordinate origin<select value={origin} onChange={e=>setOrigin(e.target.value)} style={field}><option value="geocentric">Geocentric (place retained for local chart context)</option><option value="topocentric">Topocentric (selected place coordinates + verified elevation)</option></select></label>
   <label>Reference epoch<select value={referenceEpoch} onChange={e=>setReferenceEpoch(e.target.value)} style={field}><option value="J2000.5">J2000.5 (IAE standard reference epoch)</option><option value="ECLIPTIC_OF_DATE_IAU76_80">Ecliptic of date (IAU76/80)</option></select></label>
   <label>Longitude frame<select value={frame} onChange={e=>setFrame(e.target.value)} style={field}><option value="tropical">Tropical</option><option value="sidereal">Sidereal</option></select></label>
   <label>Longitude type<select value={longitudeType} onChange={e=>setLongitudeType(e.target.value)} style={field}><option value="apparent">Apparent</option><option value="geometric">Geometric (manual sources only)</option><option value="astrometric">Astrometric (manual sources only)</option></select></label>
   {frame==="sidereal"&&<label>Ayanamsha<input required value={ayanamsha} onChange={e=>setAyanamsha(e.target.value)} style={field}/></label>}
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
    <label>NASA/JPL Ephemeris<select value={jplVersion} onChange={e=>setJplVersion(e.target.value)} style={field}><option>JPL_HORIZONS_CURRENT</option></select></label>
    <label>Indian Ephemeris edition<input value={indianVersion} onChange={e=>setIndianVersion(e.target.value)} required style={field}/></label>
    <label>Verified IMD IAE source row<select value={indianImportId} onChange={e=>{const id=e.target.value;setIndianImportId(id);const row=indianImports.find(x=>x.id===id);if(row){setIndianVersion(row.edition);setJd(String(row.epochJulianDate));setTimeScale(row.timeScale);setFrame(row.frame);setReferenceEpoch(row.referenceEpoch);setLongitudeType(row.longitudeType);}}} style={field}><option value="">Select verified IAE import…</option>{indianImports.map(x=><option key={x.id} value={x.id}>{x.edition} · JD {x.epochJulianDate} · p.{x.sourcePage} · {x.sourceTable}</option>)}</select></label>
   </div>
   <button type="button" disabled={jplBusy} onClick={fetchJpl} style={{...field,background:"#e9e1d4",fontWeight:800,cursor:"pointer"}}>{jplBusy?"Fetching from JPL…":"Fetch live NASA/JPL positions"}</button>
   <label>NASA/JPL + IMD/PAC source observations (JSON)<textarea rows={11} value={observations} onChange={e=>setObservations(e.target.value)} placeholder="Fetch JPL first, then add IMD/PAC observation with matching metadata" style={{...field,fontFamily:"monospace",fontSize:12}}/></label>
   <small>JPL quantity 31 is IAU76/80 ecliptic-of-date; IMD states its standard reference epoch is J2000.5. Do not save until the exact IAE table frame is verified and both source observations match. Printed sourcePage and exact sourceTable heading are mandatory.</small>
   <label>Research notes<textarea rows={3} maxLength={4000} value={notes} onChange={e=>setNotes(e.target.value)} style={field}/></label>
   {error&&<p role="alert" style={{color:"#b42318"}}>{error}</p>}{notice&&<p style={{color:"#247345"}}>{notice}</p>}
   <p role="status" style={{background:"#fff4dc",padding:12,borderRadius:8}}>तुलना और सेव फिलहाल बंद है: live JPL quantity 31 का frame ecliptic-of-date है, जबकि verified IAE row J2000.5 पर है। Validated frame transformation और independent accuracy fixtures उपलब्ध होने के बाद ही तुलना चालू होगी।</p>
   <button type="button" disabled={true} style={{...field,background:"#ddd",fontWeight:800,cursor:"not-allowed"}}>Comparison paused — frame validation pending</button>
  </form>
  <section style={{marginTop:24}}><h2>Verified IMD/PAC source rows</h2><p>Only Super Admin-verified source rows appear here. They retain the printed page, exact heading, epoch and convention metadata.</p>{indianImports.map(item=><article key={item.id} style={{background:"white",border:"1px solid #e7dfd4",borderRadius:10,padding:14,margin:"10px 0"}}><b>{item.edition} · JD {item.epochJulianDate} · printed page {item.sourcePage}</b><p>{item.sourceTable}</p><details><summary>Official source excerpt</summary><pre style={{whiteSpace:"pre-wrap"}}>{item.sourceExcerpt}</pre></details><p>{item.frame} · {item.referenceEpoch} · {item.longitudeType} · {item.timeScale}</p><pre style={{whiteSpace:"pre-wrap"}}>{JSON.stringify(item.planets,null,2)}</pre><small>Verified source excerpt SHA-256: {item.sourceExcerptSha256}</small></article>)}{!indianImports.length&&<p>No verified IAE source rows have been published to the research workspace yet.</p>}</section>
  <section style={{marginTop:24}}><h2>My research comparisons</h2>{rows.map(r=><article key={r.id} style={{background:"white",border:"1px solid #e7dfd4",borderRadius:10,padding:14,margin:"10px 0"}}><b>{r.epochJulianDate} JD · {r.frame} · {r.jplVersion} vs {r.indianVersion}</b><p>{Object.entries(r.differences??{}).map(([p,d])=><span key={p} style={{marginRight:16}}>{p}: {d.absoluteDifferenceDegrees.toFixed(6)}°</span>)}</p><small>{r.placeLabel} · {r.timeScale} · {r.coordinateOrigin} · IAE page {r.indianSourcePage}: {r.indianSourceTable} · {new Date(r.createdAt).toLocaleString()}</small></article>)}{!rows.length&&<p>अभी कोई comparison save नहीं हुआ।</p>}</section>
 </main>;
}
const field:React.CSSProperties={display:"block",width:"100%",padding:10,marginTop:5,border:"1px solid #d8cdbf",borderRadius:7,background:"#fff",font:"inherit"};
