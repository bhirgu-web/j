"use client";

import { useRef, useState } from "react";

type Place = { id:string; localityName?:string; displayLabel:string; latitude:number; longitude:number; timeZone:string; elevationMeters?:number|null };
type DirectoryPlace = { id:string; displayLabel:string; localityName:string; localityNameLocal?:string|null; villageStatus?:string; placeType?:"district"|"subdistrict"|"local_body"; verificationStatus:"administrative_only"; calculationReady:false; coordinateStatus:"not_provided_by_lgd" };
type MonthPreview = { releaseStatus?:string; year:number; month:number; elevationMeters?:number; days:Array<{localDate:string;sunrise?:{localTime?:string}|null;vara?:{nameHi?:string;name?:string;nameEn?:string}|null;tithi?:{name?:string;paksha?:string}|null;nakshatraPada?:{name?:string;pada?:number}|null;karana?:{name?:string}|null;yoga?:{name?:string}|null;tithiBoundaries?:{tithiStart?:{localDateTime?:string};tithiEnd?:{localDateTime?:string}}|null;karanaBoundaries?:{karanaStart?:{localDateTime?:string};karanaEnd?:{localDateTime?:string}}|null;yogaBoundaries?:{yogaStart?:{localDateTime?:string};yogaEnd?:{localDateTime?:string}}|null;nakshatraBoundaries?:{nakshatraStart?:{localDateTime?:string};nakshatraEnd?:{localDateTime?:string}}|null}>; limitations?:string[] };
type Preview = {
  releaseStatus?: string;
  localDate?: string;
  timeZone?: string;
  sunrise?: { localTime?: string; utcInstant?: string } | null;
  sunset?: { localTime?: string; utcInstant?: string } | null;
  moonrise?: { localTime?: string } | null;
  moonset?: { localTime?: string } | null;
  vara?: { nameEn?: string; nameHi?: string; lord?: string } | null;
  tithi?: { name?: string; paksha?: string; number?: number } | null;
  nakshatraPada?: { name?: string; pada?: number; lord?: string } | null;
  karana?: { name?: string } | null;
  yoga?: { name?: string } | null;
  dayTransitions?: { releaseStatus?: string; transitions?: Array<{limb:"tithi"|"karana"|"yoga"|"nakshatra";localDateTime:string;utcInstant:string;boundaryDegrees:number}>; limitations?: string[] } | null;
  tithiBoundaries?: unknown; karanaBoundaries?: unknown; yogaBoundaries?: unknown; nakshatraBoundaries?: unknown; daytimeMuhurta?: unknown; horaPeriods?: unknown; choghadiya?: unknown; lunarMonth?: unknown;
  limitations?: string[];
};

export default function PanchangPage() {
  const locationSearchRequest=useRef(0);
  const [placeQuery,setPlaceQuery]=useState(""); const [places,setPlaces]=useState<Place[]>([]); const [directoryMatches,setDirectoryMatches]=useState<DirectoryPlace[]>([]); const [selectedPlace,setSelectedPlace]=useState<Place|null>(null); const [hasSearchedPlaces,setHasSearchedPlaces]=useState(false);
  const [localDate, setLocalDate] = useState(""); const [calendarMonth,setCalendarMonth]=useState("");
  const [timeZone, setTimeZone] = useState("Asia/Kolkata");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null); const [monthPreview,setMonthPreview]=useState<MonthPreview|null>(null); const [monthBusy,setMonthBusy]=useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function searchPlaces() {
    const requestId=++locationSearchRequest.current;
    setError(""); setPreview(null); setSelectedPlace(null); setPlaces([]); setDirectoryMatches([]); setHasSearchedPlaces(false);
    try { const r=await fetch("/api/locations/birth/search?q="+encodeURIComponent(placeQuery),{cache:"no-store"}); const d=await r.json(); if(!r.ok) throw new Error(d.message||"स्थान खोज उपलब्ध नहीं है।"); if(requestId!==locationSearchRequest.current)return; setPlaces(d.results||[]); setDirectoryMatches([...(d.directoryMatches||[]),...(d.administrativeMatches||[])]); setHasSearchedPlaces(true); } catch(e) { if(requestId===locationSearchRequest.current)setError(e instanceof Error?e.message:"स्थान खोज उपलब्ध नहीं है।"); }
  }

  async function calculate() {
    setBusy(true); setError(""); setPreview(null);
    try {
      if (!selectedPlace) throw new Error("पहले सत्यापित स्थान चुनें।");
      const query = new URLSearchParams({ localDate, placeId: selectedPlace.id, includeAllDayTransitions: "true" });
      const response = await fetch("/api/panchang/local/day-preview?" + query.toString(), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Panchang गणना नहीं हो सकी।");
      setPreview(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Panchang सेवा उपलब्ध नहीं है।");
    } finally { setBusy(false); }
  }

  async function calculateMonth() {
    if(!selectedPlace || !calendarMonth) return;
    const [year,month]=calendarMonth.split("-").map(Number);
    setMonthBusy(true);setError("");setMonthPreview(null);setPreview(null);
    try { const query=new URLSearchParams({year:String(year),month:String(month),placeId:selectedPlace.id}); const response=await fetch("/api/panchang/local/month-preview?"+query.toString(),{cache:"no-store"}); const data=await response.json(); if(!response.ok) throw new Error(data.message||"मासिक पंचांग नहीं मिल सका।"); setMonthPreview(data); } catch(e) { setError(e instanceof Error?e.message:"मासिक पंचांग सेवा उपलब्ध नहीं है।"); } finally { setMonthBusy(false); }
  }

  const browserLocalNow = new Date();
  const browserLocalMonth = `${browserLocalNow.getFullYear()}-${String(browserLocalNow.getMonth()+1).padStart(2,"0")}`;
  const activeMonth=calendarMonth || localDate.slice(0,7) || browserLocalMonth;
  const [calendarYear,calendarMonthNumber]=activeMonth.split("-").map(Number);
  const calendarOffset=new Date(Date.UTC(calendarYear,calendarMonthNumber-1,1)).getUTCDay();
  const daysInMonth=new Date(Date.UTC(calendarYear,calendarMonthNumber,0)).getUTCDate();
  const calendarCells=[...Array(calendarOffset).fill(0),...Array.from({length:daysInMonth},(_,i)=>i+1)];
  const rows = preview ? [
    ["वार", preview.vara?.nameHi || preview.vara?.nameEn || "—"],
    ["तिथि", preview.tithi ? `${preview.tithi.paksha || ""} ${preview.tithi.name || ""}` : "—"],
    ["नक्षत्र", preview.nakshatraPada ? `${preview.nakshatraPada.name || ""} · पाद ${preview.nakshatraPada.pada ?? "—"}` : "—"],
    ["योग", preview.yoga?.name || "—"],
    ["करण", preview.karana?.name || "—"],
    ["सूर्योदय", preview.sunrise?.localTime || "उपलब्ध नहीं"],
    ["सूर्यास्त", preview.sunset?.localTime || "उपलब्ध नहीं"],
    ["चन्द्रोदय", preview.moonrise?.localTime || "उपलब्ध नहीं"],
    ["चन्द्रास्त", preview.moonset?.localTime || "उपलब्ध नहीं"],
  ] : [];

  return <main style={{maxWidth:900,margin:"0 auto",padding:"32px 18px",color:"#30251e"}}>
    <a href="/" style={{color:"inherit",textDecoration:"none",fontWeight:700}}>ॐ कर्म फल ज्योतिष</a>
    <p style={{marginTop:34,color:"#8a6736",letterSpacing:2,fontSize:12}}>दैनिक पंचांग</p>
    <h1 style={{fontSize:34,margin:"8px 0"}}>स्थानीय पंचांग</h1>
    <p style={{color:"#766b61",lineHeight:1.7}}>अपनी तारीख और सत्यापित स्थान चुनें। परिणाम चुने गए स्थान के स्थानीय समय के अनुसार होगा। राष्ट्रीय पंचांग एक अलग प्रोफ़ाइल है।</p><p><a href="/panchang/rashtriya" style={{color:"#6e4b2f",fontWeight:700}}>राष्ट्रीय पंचांग प्रोफ़ाइल देखें →</a></p>
    <section style={{marginTop:22}}>
      <label>स्थान खोजें (verified location directory)<input value={placeQuery} onChange={e=>{locationSearchRequest.current++;setPlaceQuery(e.target.value);setSelectedPlace(null);setPlaces([]);setDirectoryMatches([]);setHasSearchedPlaces(false);setPreview(null);setMonthPreview(null);setLatitude("");setLongitude("");setTimeZone("Asia/Kolkata");setError("");}} placeholder="शहर, कस्बा या जिला" style={field}/></label>
      <button onClick={searchPlaces} disabled={placeQuery.trim().length<2} style={button}>स्थान खोजें</button>
      {places.length>0&&<div style={{display:"grid",gap:8}} aria-label="सत्यापित स्थान परिणाम">{places.map(p=><button key={p.id} onClick={()=>{setSelectedPlace(p);setPlaces([]);setHasSearchedPlaces(false);setPreview(null);setMonthPreview(null);setTimeZone(p.timeZone);setLatitude(String(p.latitude));setLongitude(String(p.longitude));}} style={{...placeButton,textAlign:"left"}}>{p.displayLabel} · {p.timeZone}</button>)}</div>}{directoryMatches.length>0&&<div style={{marginTop:12,padding:12,border:"1px solid #e7dccb",borderRadius:8}} aria-label="LGD प्रशासनिक स्थान परिणाम"><strong>LGD प्रशासनिक निर्देशिका · पंचांग गणना के लिए अभी सत्यापित नहीं</strong><p style={{fontSize:13,color:"#766b61"}}>ये सरकारी प्रशासनिक नाम/code हैं। निर्देशांक, ऊँचाई और timezone अभी सत्यापित नहीं हैं; इसलिए अभी इनका स्थानीय पंचांग नहीं निकाला जा सकता।</p>{directoryMatches.map(p=><div key={p.id} style={{padding:"8px 0",borderTop:"1px solid #eee4d7"}}><strong>{p.localityNameLocal||p.localityName}</strong><div style={{fontSize:13}}>{p.displayLabel}</div><small>{p.placeType==="district"?"जिला":p.placeType==="subdistrict"?"उप-जिला / तहसील":p.placeType==="local_body"?"स्थानीय निकाय":p.villageStatus||"गाँव"} · LGD · coordinate verification pending</small></div>)}</div>}{hasSearchedPlaces&&places.length===0&&directoryMatches.length===0&&!selectedPlace&&<p role="status" style={{padding:12,border:"1px solid #e8c9c2",background:"#fff5f2",color:"#793c35",lineHeight:1.6}}>“{placeQuery.trim()}” के लिए अभी कोई सत्यापित स्थान उपलब्ध नहीं है। शहर के साथ जिला या राज्य लिखकर फिर खोजें। यदि स्थान सूची में नहीं है, तो उसे Admin द्वारा स्रोत-जाँच और स्वतंत्र सत्यापन के बाद ही उपलब्ध कराया जा सकता है।</p>}
      {selectedPlace&&<p role="status" style={{padding:10,background:"#f5f1e8",borderRadius:8}}>चुना गया स्थान: <strong>{selectedPlace.displayLabel}</strong></p>}
    </section>
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:14,marginTop:22}}>
      <label>तारीख<input type="date" value={localDate} onChange={e=>{setLocalDate(e.target.value);setCalendarMonth(e.target.value.slice(0,7));setPreview(null);setMonthPreview(null);}} style={field}/></label>
      <label>समय क्षेत्र (IANA)<input value={timeZone} readOnly placeholder="Asia/Kolkata" style={field}/></label>
      <label>अक्षांश<input inputMode="decimal" value={latitude} readOnly placeholder="जैसे 26.9124" style={field}/></label>
      <label>देशांतर<input inputMode="decimal" value={longitude} readOnly placeholder="जैसे 75.7873" style={field}/></label>
    </section>
    <section style={{marginTop:20,border:"1px solid #e7dccb",borderRadius:12,padding:14}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
        <strong>मासिक कैलेंडर · दिन चुनें</strong>
        <input type="month" value={activeMonth} onChange={e=>{setCalendarMonth(e.target.value);setLocalDate("");setPreview(null);setMonthPreview(null);}} style={{padding:8,border:"1px solid #d9cdbb",borderRadius:8}}/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(7,minmax(0,1fr))",gap:5,marginTop:12}}>
        {["रवि","सोम","मंगल","बुध","गुरु","शुक्र","शनि"].map(day=><div key={day} style={{textAlign:"center",fontSize:11,color:"#766b61"}}>{day}</div>)}
        {calendarCells.map((day,index)=>day===0?<div key={"blank-"+index}/>:<button key={day} onClick={()=>{setLocalDate(`${activeMonth}-${String(day).padStart(2,"0")}`);setPreview(null);setMonthPreview(null);}} style={{padding:9,border:"1px solid #e7dccb",borderRadius:7,background:localDate===`${activeMonth}-${String(day).padStart(2,"0")}`?"#6e4b2f":"#fff",color:localDate===`${activeMonth}-${String(day).padStart(2,"0")}`?"white":"#30251e"}}>{day}</button>)}
      </div>
    </section>
    <button onClick={calculateMonth} disabled={monthBusy || !selectedPlace || !calendarMonth} style={button}>{monthBusy?"मासिक गणना हो रही है…":"पूरे महीने का पंचांग देखें"}</button>
    {monthPreview&&<div style={{overflowX:"auto",marginTop:12}}><p><strong>स्थान:</strong> {selectedPlace?.displayLabel || "स्थान उपलब्ध नहीं"} · Research-only मासिक सूर्योदय-स्नैपशॉट · {monthPreview.days.length} दिन · सूर्योदय snapshot और अंग परिवर्तन समय · ऊँचाई: {monthPreview.elevationMeters===undefined?"निर्दिष्ट नहीं":`${monthPreview.elevationMeters} मीटर समुद्र तल से`}</p><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["तारीख","वार","तिथि · समय","नक्षत्र · समय","योग · समय","करण · समय","सूर्योदय"].map(x=><th key={x} style={monthCell}>{x}</th>)}</tr></thead><tbody>{monthPreview.days.map(day=><tr key={day.localDate}><td style={monthCell}>{day.localDate.slice(-2)}</td><td style={monthCell}>{day.vara?.nameHi||day.vara?.nameEn||day.vara?.name||"—"}</td><td style={monthCell}>{day.tithi?`${day.tithi.paksha||""} ${day.tithi.name||""}`:"—"}<small style={{display:"block"}}>आरम्भ: {day.tithiBoundaries?.tithiStart?.localDateTime||"—"}</small><small style={{display:"block"}}>समाप्ति: {day.tithiBoundaries?.tithiEnd?.localDateTime||"—"}</small></td><td style={monthCell}>{day.nakshatraPada?`${day.nakshatraPada.name||""} (${day.nakshatraPada.pada||"—"})`:"—"}<small style={{display:"block"}}>आरम्भ: {day.nakshatraBoundaries?.nakshatraStart?.localDateTime||"—"}</small><small style={{display:"block"}}>समाप्ति: {day.nakshatraBoundaries?.nakshatraEnd?.localDateTime||"—"}</small></td><td style={monthCell}>{day.yoga?.name||"—"}<small style={{display:"block"}}>आरम्भ: {day.yogaBoundaries?.yogaStart?.localDateTime||"—"}</small><small style={{display:"block"}}>समाप्ति: {day.yogaBoundaries?.yogaEnd?.localDateTime||"—"}</small></td><td style={monthCell}>{day.karana?.name||"—"}<small style={{display:"block"}}>आरम्भ: {day.karanaBoundaries?.karanaStart?.localDateTime||"—"}</small><small style={{display:"block"}}>समाप्ति: {day.karanaBoundaries?.karanaEnd?.localDateTime||"—"}</small></td><td style={monthCell}>{day.sunrise?.localTime||"—"}</td></tr>)}</tbody></table><ul>{monthPreview.limitations?.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
    <button onClick={calculate} disabled={busy || !selectedPlace || !localDate || !latitude || !longitude || !timeZone.trim()} style={button}>{busy ? "गणना हो रही है…" : "पंचांग देखें"}</button>
    {error && <p role="alert" style={{padding:12,background:"#fff0ed",color:"#a32920",borderRadius:8}}>{error}</p>}
    {preview && <section style={{marginTop:24,border:"1px solid #e7dccb",borderRadius:14,padding:18}}>
      <h2 style={{fontSize:23,marginTop:0}}>{preview.localDate} · {selectedPlace?.localityName || selectedPlace?.displayLabel || "स्थान उपलब्ध नहीं"}</h2><p style={{padding:12,background:"#f5f1e8",borderRadius:8}}>पंचांग स्थान: <strong>{selectedPlace?.displayLabel || "स्थान उपलब्ध नहीं"}</strong> · समय क्षेत्र: {preview.timeZone || selectedPlace?.timeZone || "—"}</p>
      <p style={{fontSize:12,color:"#8a6736"}}>RESEARCH PREVIEW — अभी प्रमाणित/अंतिम धार्मिक पंचांग नहीं</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12}}>
        {rows.map(([label,value])=><div key={label} style={{padding:12,background:"#faf7f1",borderRadius:9}}><div style={{fontSize:12,color:"#766b61"}}>{label}</div><strong>{value}</strong></div>)}
      </div>
      {preview.dayTransitions?.transitions?.length ? <section style={{marginTop:16}}>
        <h3 style={{fontSize:18}}>पूरे स्थानीय दिन के परिवर्तन</h3>
        <p style={{fontSize:12,color:"#8a6736"}}>Research-only · स्थानीय समय · {preview.dayTransitions.transitions.length} transitions</p>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr>{["स्थानीय समय","अंग","सीमा (डिग्री)"].map(x=><th key={x} style={monthCell}>{x}</th>)}</tr></thead><tbody>{preview.dayTransitions.transitions.map((item,index)=><tr key={item.limb+"-"+item.utcInstant+"-"+index}><td style={monthCell}>{item.localDateTime}</td><td style={monthCell}>{item.limb==="tithi"?"तिथि":item.limb==="karana"?"करण":item.limb==="yoga"?"योग":"नक्षत्र"}</td><td style={monthCell}>{item.boundaryDegrees.toFixed(6)}°</td></tr>)}</tbody></table></div>
      </section> : null}
      <button onClick={()=>window.print()} style={button}>प्रिंट / PDF में सेव करें</button>
      <details style={{marginTop:18}}><summary>विस्तृत गणना और समय-सीमाएँ (research data)</summary>
        {([["पूरे दिन के अंग परिवर्तन",preview.dayTransitions],["तिथि परिवर्तन",preview.tithiBoundaries],["करण परिवर्तन",preview.karanaBoundaries],["योग परिवर्तन",preview.yogaBoundaries],["नक्षत्र परिवर्तन",preview.nakshatraBoundaries],["राहुकाल / यमगण्ड / गुलिक",preview.daytimeMuhurta],["होरा",preview.horaPeriods],["चौघड़िया",preview.choghadiya],["चन्द्र मास शोध परिणाम",preview.lunarMonth]] as const).map(([label,value])=><div key={label} style={{marginTop:12}}><strong>{label}</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:12,background:"#faf7f1",padding:10,borderRadius:8}}>{value===null||value===undefined?"उपलब्ध नहीं":JSON.stringify(value,null,2)}</pre></div>)}
      </details>
      {preview.limitations?.length ? <div style={{marginTop:18}}><strong>सीमाएँ</strong><ul>{preview.limitations.map((x,i)=><li key={i}>{x}</li>)}</ul></div> : null}
    </section>}
  </main>;
}

const monthCell: React.CSSProperties = {padding:8,border:"1px solid #e7dccb",textAlign:"left",verticalAlign:"top"};
const placeButton: React.CSSProperties = {padding:12,border:"1px solid #e7dccb",borderRadius:8,background:"#fff",color:"#30251e",cursor:"pointer"};
const field: React.CSSProperties = {display:"block",width:"100%",padding:12,marginTop:6,border:"1px solid #d9cdbb",borderRadius:8,background:"white",fontSize:16};
const button: React.CSSProperties = {margin:"18px 0",padding:"12px 22px",border:0,borderRadius:9,background:"#6e4b2f",color:"white",fontWeight:700,cursor:"pointer"};
