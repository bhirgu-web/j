"use client";

import { useRef, useState } from "react";

type Place = { id:string; displayLabel:string; localityName:string; districtName:string; stateProvinceName:string; countryName:string; timeZone:string };
type DirectoryPlace = { id:string; displayLabel:string; localityName:string; localityNameLocal?:string|null; villageStatus?:string; placeType?:"district"|"subdistrict"|"local_body"; verificationStatus:"administrative_only"; calculationReady:false; coordinateStatus:"not_provided_by_lgd" };
type VargaPosition = { navamsa?:{navamsaSign:number}; hora?:{horaSign:number}; drekkana?:{drekkanaSign:number}; chaturthamsa?:{chaturthamsaSign:number}; saptamsa?:{saptamsaSign:number}; dasamsa?:{dasamsaSign:number}; dwadasamsa?:{dwadasamsaSign:number}; shodasamsa?:{shodasamsaSign:number}; vimsamsa?:{vimsamsaSign:number}; chaturvimsamsa?:{chaturvimsamsaSign:number}; bhamsa?:{bhamsaSign:number}; trimsamsa?:{trimsamsaSign:number}; khavedamsa?:{khavedamsaSign:number}; akshavedamsa?:{akshavedamsaSign:number}; shashtiamsa?:{bphsLiteralAriesSign:number;natalSignCountSign:number;birthTimeSensitivityWarning:string} };
type SiderealPosition = VargaPosition & { sign:{nameHi:string;nameEn:string}; longitudeDegrees:number; degreesMinutesSeconds:{degrees:number;minutes:number;seconds:number}; nakshatra:string; pada:number; wholeSignHouse:number };
type ChartLayout = { cells:Array<{cellIndex:number;houseNumber:number;signIndex:number;placements:Array<{id:string}>}> };
type DashaPeriod = {lord?:string;antardashaLord?:string;pratyantardashaLord?:string;sookshmaLord?:string;pranaLord?:string;startUtc:string;endUtc:string;durationDays?:number;balanceAtBirthDays?:number|null};
type DashaLevel = "antardashaPeriods"|"pratyantardashaPeriods"|"sookshmaPeriods"|"pranaPeriods";
type ShadbalaReadiness = {releaseStatus:"research_only";status:"not_calculated";isComplete:false;missingComponents:Array<"sthana"|"dig"|"kala"|"cheshta"|"naisargika"|"drik">;components:Record<"sthana"|"dig"|"kala"|"cheshta"|"naisargika"|"drik",{status:"blocked";missingRequirements:string[]}>;totalVirupas:null;totalRupas:null;warnings:string[]};
type KundliResult = { releaseStatus?:string; ascendant?:SiderealPosition; planets?:Array<SiderealPosition & {body:string;motion:string;dignity?:{status?:string};naisargikaBala?:{virupas:number;rupas:number;warnings:string[]};shadbalaReadiness?:ShadbalaReadiness}>; chartLayouts?:{northIndian?:ChartLayout;southIndian?:ChartLayout}; vargaChartLayouts?:Record<string,{northIndian?:ChartLayout;southIndian?:ChartLayout;alternateNorthIndian?:ChartLayout;alternateSouthIndian?:ChartLayout}>; vimshottariAtBirth?:{periods:DashaPeriod[];startingLord:string;balanceAtBirthDays:number;yearLengthDays:number}; vimshottariBirthTimeline?:{startingMahadasha:{lord:string;startUtc:string;endUtc:string};antardashaPeriods:DashaPeriod[];pratyantardashaPeriods:DashaPeriod[];sookshmaPeriods:DashaPeriod[];pranaPeriods:DashaPeriod[];limitations:string[]}; ashtakavarga?:{bhinnashtakavarga:Record<string,number[]>;sarvashtakavarga:number[];bhinnashtakavargaByHouseFromLagna?:Record<string,number[]>;planetTotals:Record<string,number>;sarvaTotal:number;limitations:string[]}; limitations?:string[] };

const shadbalaComponentLabels: Record<"sthana"|"dig"|"kala"|"cheshta"|"naisargika"|"drik", string> = {
  sthana: "स्थान बल",
  dig: "दिक् बल",
  kala: "काल बल",
  cheshta: "चेष्टा बल",
  naisargika: "नैसर्गिक बल",
  drik: "दृग् बल",
};

export default function KundliPage() {
  const locationSearchRequest=useRef(0);
  const [search,setSearch]=useState(""); const [places,setPlaces]=useState<Place[]>([]); const [directoryMatches,setDirectoryMatches]=useState<DirectoryPlace[]>([]); const [hasSearchedPlaces,setHasSearchedPlaces]=useState(false);
  const [place,setPlace]=useState<Place|null>(null); const [jatakName,setJatakName]=useState(""); const [localDate,setLocalDate]=useState(""); const [localTime,setLocalTime]=useState("");
  const [result,setResult]=useState<KundliResult|null>(null); const [dashaLevel,setDashaLevel]=useState<DashaLevel>("antardashaPeriods"); const [dashaPage,setDashaPage]=useState(0); const [division,setDivision]=useState("1"); const [d60Convention,setD60Convention]=useState<"bphs"|"natal">("bphs"); const [chartStyle,setChartStyle]=useState<"northIndian"|"southIndian">("northIndian"); const [busy,setBusy]=useState(false); const [error,setError]=useState("");

  async function findPlaces() {
    const requestId=++locationSearchRequest.current;
    setError(""); setPlace(null); setPlaces([]); setDirectoryMatches([]); setHasSearchedPlaces(false);
    try { const r=await fetch("/api/locations/birth/search?q="+encodeURIComponent(search),{cache:"no-store"}); const d=await r.json(); if(requestId!==locationSearchRequest.current)return; if(!r.ok) throw new Error(d.message||"जन्म स्थान खोज नहीं सका।"); setPlaces(d.results||[]); setDirectoryMatches([...(d.directoryMatches||[]),...(d.administrativeMatches||[])]); setHasSearchedPlaces(true); }
    catch(e){if(requestId===locationSearchRequest.current)setError(e instanceof Error?e.message:"स्थान खोज उपलब्ध नहीं है।");}
  }
  async function calculate() {
    if(!place) {setError("सूची से सत्यापित जन्म स्थान चुनें।");return;}
    setBusy(true);setError("");setResult(null);setDashaPage(0);
    try {
      const r=await fetch("/api/customer/kundli/preview",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({birthPlaceId:place.id,localDate,localTime,...(jatakName.trim()?{jatakName:jatakName.trim()}: {})})});
      const d=await r.json();
      if(r.status===401){window.location.href="/login?next=/kundli";return;}
      if(!r.ok) throw new Error(d.message || (r.status===403 ? "Kundli research preview अभी इस environment में enabled नहीं है।" : "Kundli गणना नहीं हो सकी।"));
      if (!d.kundli || !Array.isArray(d.kundli.planets)) throw new Error("Kundli response format अभी उपलब्ध नहीं है।");
      setResult(d.kundli);
    } catch(e){setError(e instanceof Error?e.message:"Kundli सेवा उपलब्ध नहीं है。");}
    finally{setBusy(false);}
  }

  const signNames=["मेष","वृषभ","मिथुन","कर्क","सिंह","कन्या","तुला","वृश्चिक","धनु","मकर","कुम्भ","मीन"];
  function vargaSign(p:SiderealPosition) {
    const d=Number(division);
    if(d===1) return [Math.floor(p.longitudeDegrees/30)+1];
    const key:Record<number,keyof VargaPosition>={2:"hora",3:"drekkana",4:"chaturthamsa",7:"saptamsa",9:"navamsa",10:"dasamsa",12:"dwadasamsa",16:"shodasamsa",20:"vimsamsa",24:"chaturvimsamsa",27:"bhamsa",30:"trimsamsa",40:"khavedamsa",45:"akshavedamsa",60:"shashtiamsa"};
    const item=p[key[d]];
    if(!item) return [];
    if(d===60) { const v=item as NonNullable<SiderealPosition["shashtiamsa"]>; return [v.bphsLiteralAriesSign,v.natalSignCountSign]; }
    const prop=Object.keys(item).find(k=>k.endsWith("Sign") && k!=="rashiSign");
    const value=prop ? Number((item as unknown as Record<string,unknown>)[prop]) : NaN;
    return Number.isInteger(value)&&value>=1&&value<=12?[value]:[];
  }

  const selectedVargaLayouts = result?.vargaChartLayouts?.[division];
  const activeChartLayout = Number(division)===1 ? result?.chartLayouts?.[chartStyle] : Number(division)===60
    ? (d60Convention==="bphs" ? selectedVargaLayouts?.[chartStyle] : (chartStyle==="northIndian" ? selectedVargaLayouts?.alternateNorthIndian : selectedVargaLayouts?.alternateSouthIndian))
    : selectedVargaLayouts?.[chartStyle];
  const dashaPeriods = result?.vimshottariBirthTimeline?.[dashaLevel] ?? [];
  const dashaLordLabel:Record<DashaLevel,string>={antardashaPeriods:"अंतर्दशा",pratyantardashaPeriods:"प्रत्यंतर दशा",sookshmaPeriods:"सूक्ष्म दशा",pranaPeriods:"प्राण दशा"};
  const dashaLordFor=(p:DashaPeriod)=>p.antardashaLord??p.pratyantardashaLord??p.sookshmaLord??p.pranaLord??"—";
  const DASHA_PAGE_SIZE=100;
  const dashaPageCount=Math.max(1,Math.ceil(dashaPeriods.length/DASHA_PAGE_SIZE));
  const visibleDashaPeriods=dashaPeriods.slice(dashaPage*DASHA_PAGE_SIZE,(dashaPage+1)*DASHA_PAGE_SIZE);

  return <main style={{maxWidth:980,margin:"0 auto",padding:"32px 18px",color:"#30251e"}}>
    <a href="/" style={{color:"inherit",textDecoration:"none",fontWeight:700}}>ॐ कर्म फल ज्योतिष</a>
    <p style={{marginTop:34,color:"#8a6736",letterSpacing:2,fontSize:12}}>जन्म कुंडली</p>
    <h1 style={{fontSize:34,margin:"8px 0"}}>अपनी जन्म कुंडली</h1>
    <p style={{color:"#766b61",lineHeight:1.7}}>सही गणना के लिए जन्म की तारीख, स्थानीय समय और सत्यापित जन्म स्थान आवश्यक हैं।</p>
    <section style={{border:"1px solid #e7dccb",borderRadius:14,padding:18,marginTop:22}}>
      <label>जन्म स्थान खोजें<input value={search} onChange={e=>{locationSearchRequest.current++;setSearch(e.target.value);setPlace(null);setPlaces([]);setDirectoryMatches([]);setHasSearchedPlaces(false);setResult(null);setError("");}} placeholder="गाँव, शहर या जिला" style={field}/></label>
      <button onClick={findPlaces} disabled={search.trim().length<2} style={button}>स्थान खोजें</button>
      {places.length>0&&<div style={{display:"grid",gap:8,marginTop:8}} aria-label="सत्यापित जन्म स्थान परिणाम">{places.map(p=><button key={p.id} onClick={()=>{setPlace(p);setPlaces([]);setHasSearchedPlaces(false);setResult(null);setError("");setDivision("1");setDashaPage(0);}} style={{...placeButton,textAlign:"left"}}>{p.displayLabel}</button>)}</div>}{directoryMatches.length>0&&<div style={{marginTop:12,padding:12,border:"1px solid #e7dccb",borderRadius:8}} aria-label="LGD प्रशासनिक स्थान परिणाम"><strong>LGD प्रशासनिक निर्देशिका · गणना के लिए अभी सत्यापित नहीं</strong><p style={{fontSize:13,color:"#766b61"}}>ये सरकारी प्रशासनिक नाम/code हैं। निर्देशांक, ऊँचाई और timezone अभी सत्यापित नहीं हैं; इसलिए इन्हें अभी जन्म स्थान के रूप में चुनकर कुंडली नहीं बनाई जा सकती।</p>{directoryMatches.map(p=><div key={p.id} style={{padding:"8px 0",borderTop:"1px solid #eee4d7"}}><strong>{p.localityNameLocal||p.localityName}</strong><div style={{fontSize:13}}>{p.displayLabel}</div><small>{p.placeType==="district"?"जिला":p.placeType==="subdistrict"?"उप-जिला / तहसील":p.placeType==="local_body"?"स्थानीय निकाय":p.villageStatus||"गाँव"} · LGD · coordinate verification pending</small></div>)}</div>}{hasSearchedPlaces&&places.length===0&&directoryMatches.length===0&&!place&&<p role="status" style={{padding:12,marginTop:8,border:"1px solid #e8c9c2",background:"#fff5f2",color:"#793c35",borderRadius:8,lineHeight:1.6}}>“{search.trim()}” के लिए verified स्थान नहीं मिला। अभी स्थान निर्देशिका में पर्याप्त सत्यापित शहर/कस्बे उपलब्ध नहीं हैं। दूसरे नाम या हिंदी/अंग्रेज़ी वर्तनी से खोजें; नए स्थान को Admin द्वारा स्रोत-जाँच और स्वतंत्र सत्यापन के बाद ही गणना के लिए उपलब्ध कराया जा सकता है।</p>}
      {place&&<p role="status" style={{padding:10,background:"#f5f1e8",borderRadius:8}}>चुना गया स्थान: <strong>{place.displayLabel}</strong> · {place.timeZone}</p>}
      <label style={{display:"block",marginTop:16}}>जातक का नाम (वैकल्पिक)<input value={jatakName} onChange={e=>setJatakName(e.target.value)} maxLength={100} placeholder="जातक का नाम" style={field}/></label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:14,marginTop:16}}>
        <label>जन्म तारीख<input type="date" value={localDate} onChange={e=>setLocalDate(e.target.value)} style={field}/></label>
        <label>जन्म का स्थानीय समय<input type="time" value={localTime} onChange={e=>setLocalTime(e.target.value)} style={field}/></label>
      </div>
      <button onClick={calculate} disabled={busy||!place||!localDate||!localTime} style={button}>{busy?"गणना हो रही है…":"कुंडली बनाएं"}</button>
    </section>
    {error&&<p role="alert" style={{padding:12,background:"#fff0ed",color:"#a32920",borderRadius:8}}>{error}</p>}
    {result&&<section style={{marginTop:24,border:"1px solid #e7dccb",borderRadius:14,padding:18}}>
      <h2 style={{fontSize:24}}>कुंडली परिणाम</h2><p style={{padding:12,background:"#f5f1e8",borderRadius:8}}>जन्म स्थान: <strong>{place?.displayLabel || [place?.localityName,place?.districtName,place?.stateProvinceName,place?.countryName].filter(Boolean).join(", ") || "स्थान उपलब्ध नहीं"}</strong>{place?.timeZone ? ` · ${place.timeZone}` : ""}</p>{jatakName.trim()&&<p>जातक: <strong>{jatakName.trim()}</strong></p>}<p style={{fontSize:12,color:"#8a6736"}}>RESEARCH PREVIEW — प्रमाणित अंतिम फलादेश नहीं</p>
      <p><strong>लग्न:</strong> {result.ascendant?.sign?.nameHi} ({result.ascendant?.sign?.nameEn}) · नक्षत्र {result.ascendant?.nakshatra} · पाद {result.ascendant?.pada}</p>
      <label style={{display:"block",margin:"18px 0 10px"}}>चार्ट शैली
        <select value={chartStyle} onChange={e=>setChartStyle(e.target.value as "northIndian"|"southIndian")} style={field}>
          <option value="northIndian">उत्तर भारतीय (भाव-आधारित)</option>
          <option value="southIndian">दक्षिण भारतीय (राशि-आधारित)</option>
        </select>
      </label>
      {Number(division)===60&&<label style={{display:"block",margin:"10px 0"}}>D60 गणना परंपरा
        <select value={d60Convention} onChange={e=>setD60Convention(e.target.value as "bphs"|"natal")} style={field}>
          <option value="bphs">BPHS literal Aries-based</option><option value="natal">Natal-sign-count alternative</option>
        </select>
      </label>}
      {activeChartLayout&&<div aria-label={`D${division} कुंडली चार्ट`} style={{display:"grid",gridTemplateColumns:`repeat(${chartStyle==="northIndian"?3:4},minmax(0,1fr))`,gap:4,margin:"14px 0"}}>
        {activeChartLayout.cells.map(cell=><div key={cell.cellIndex} style={{minHeight:78,border:"1px solid #cdbb9e",borderRadius:5,padding:6,background:cell.houseNumber===1?"#f5ead8":"#fffdf9",fontSize:12}}>
          {cell.houseNumber>0?<><strong>{chartStyle==="northIndian"?"भाव "+cell.houseNumber:"राशि "+signNames[cell.signIndex]}</strong><div>{cell.placements.map(p=>p.id).join(", ")||"—"}</div><small>{chartStyle==="southIndian"?"भाव "+cell.houseNumber:"राशि "+signNames[cell.signIndex]}</small></>:""}
        </div>)}
      </div>}
      <label style={{display:"block",margin:"18px 0 10px"}}>विभाजित कुंडली (Shodashavarga)
        <select value={division} onChange={e=>setDivision(e.target.value)} style={field}>
          {[[1,"D1 · राशि"],[2,"D2 · होरा"],[3,"D3 · द्रेष्काण"],[4,"D4 · चतुर्थांश"],[7,"D7 · सप्तांश"],[9,"D9 · नवांश"],[10,"D10 · दशांश"],[12,"D12 · द्वादशांश"],[16,"D16 · षोडशांश"],[20,"D20 · विंशांश"],[24,"D24 · चतुर्विंशांश"],[27,"D27 · भांश"],[30,"D30 · त्रिंशांश"],[40,"D40 · खवेदांश"],[45,"D45 · अक्षवेदांश"],[60,"D60 · षष्ट्यांश"]].map(([n,label])=><option key={n} value={String(n)}>{label}</option>)}
        </select>
      </label>
      {Number(division)===60&&<p style={{fontSize:13,color:"#8a6736"}}>D60 में दो शोध-परंपरागत sign mappings दिखाई जा रही हैं। जन्म समय की शुद्धता अत्यंत महत्वपूर्ण है।</p>}
      <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["लग्न / ग्रह","D1 राशि","अंश","नक्षत्र","पाद","भाव","D9 नवांश","D60 षष्ट्यांश (दो शोध mapping)",`D${division} चयनित वर्ग`,"गरिमा / स्थिति","गति","नैसर्गिक बल (Virupas)"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{[...(result.ascendant?[{...result.ascendant,body:"लग्न"}]:[]),...(result.planets??[])].map(p=><tr key={p.body}><td style={cell}>{p.body}</td><td style={cell}>{p.sign.nameHi}</td><td style={cell}>{p.degreesMinutesSeconds.degrees}° {p.degreesMinutesSeconds.minutes}′ {p.degreesMinutesSeconds.seconds}″</td><td style={cell}>{p.nakshatra}</td><td style={cell}>{p.pada}</td><td style={cell}>{p.wholeSignHouse}</td><td style={cell}>{p.navamsa?.navamsaSign ? signNames[p.navamsa.navamsaSign-1] : "—"}</td><td style={cell}>{p.shashtiamsa ? [p.shashtiamsa.bphsLiteralAriesSign,p.shashtiamsa.natalSignCountSign].map(n=>signNames[n-1]).join(" / ") : "—"}</td><td style={cell}>{vargaSign(p).map(n=>signNames[n-1]).join(" / ") || "—"}</td><td style={cell}>{"dignity" in p ? p.dignity?.status ?? "—" : "—"}</td><td style={cell}>{"motion" in p ? p.motion : "—"}</td><td style={cell}>{"naisargikaBala" in p ? p.naisargikaBala?.virupas.toFixed(2) ?? "—" : "—"}</td></tr>)}</tbody></table></div>
      <p style={{fontSize:12,color:"#8a6736"}}>नैसर्गिक बल केवल Shadbala का एक घटक है; इसे कुल षड्बल न समझें।</p>
      {result.planets?.some(p=>p.shadbalaReadiness)&&<section style={{marginTop:18,border:"1px solid #e7dccb",borderRadius:10,padding:14}}>
        <h3 style={{fontSize:18,marginTop:0}}>षड्बल गणना की तैयारी</h3>
        <p style={{fontSize:13,color:"#8a6736"}}>यह अभी शोध-स्थिति है, गणना किया हुआ षड्बल नहीं। सभी छह घटक प्रमाणित inputs और स्वीकृत पद्धति मिलने तक अवरुद्ध हैं; कुल Virupas/Rupas जानबूझकर उपलब्ध नहीं हैं।</p>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["ग्रह","स्थिति","अपूर्ण घटक","कुल Virupas"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{result.planets.filter(p=>p.shadbalaReadiness).map(p=><tr key={p.body}><td style={cell}>{p.body}</td><td style={cell}>गणना नहीं हुई · शोध</td><td style={cell}>{p.shadbalaReadiness!.missingComponents.join(", ")}</td><td style={cell}>—</td></tr>)}</tbody></table></div>
        <details style={{marginTop:10}}><summary>हर घटक की आवश्यकताएँ देखें</summary>{result.planets.filter(p=>p.shadbalaReadiness).map(p=><div key={p.body} style={{marginTop:10}}><strong>{p.body}</strong><ul>{Object.entries(p.shadbalaReadiness!.components).map(([component,readiness])=><li key={component}><strong>{shadbalaComponentLabels[component as keyof typeof shadbalaComponentLabels] ?? component}</strong>: {readiness.missingRequirements.join(" ")}</li>)}</ul></div>)}</details>
      </section>}
      {Number(division)===60&&<p style={{fontSize:12,color:"#8a6736"}}>दोनों D60 signs क्रमशः BPHS literal Aries-based और natal-sign-count conventions हैं।</p>}
      {result.vimshottariAtBirth&&<section style={{marginTop:22,borderTop:"1px solid #e7dccb",paddingTop:16}}>
        <h3 style={{fontSize:20}}>विंशोत्तरी महादशा</h3>
        <p>जन्म पर प्रारम्भिक महादशा: <strong>{result.vimshottariAtBirth.startingLord}</strong> · शेष अवधि: {result.vimshottariAtBirth.balanceAtBirthDays.toFixed(2)} दिन · वर्ष-पद्धति: {result.vimshottariAtBirth.yearLengthDays} दिन</p>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{["महादशा","आरम्भ (UTC)","समाप्ति (UTC)","अवधि (दिन)"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{result.vimshottariAtBirth.periods.map((p,i)=><tr key={i}><td style={cell}>{p.lord}</td><td style={cell}>{p.startUtc.slice(0,10)}</td><td style={cell}>{p.endUtc.slice(0,10)}</td><td style={cell}>{p.durationDays?.toFixed(2)??"—"}</td></tr>)}</tbody></table></div>
        {result.vimshottariBirthTimeline&&<details style={{marginTop:12}}><summary>जन्म-प्रारम्भिक महादशा के अंतर्दशा से प्राण तक विवरण</summary>
          <p>प्रारम्भिक महादशा: {result.vimshottariBirthTimeline.startingMahadasha.lord} · {result.vimshottariBirthTimeline.startingMahadasha.startUtc.slice(0,10)} – {result.vimshottariBirthTimeline.startingMahadasha.endUtc.slice(0,10)}</p>
          <p>अंतर्दशा: {result.vimshottariBirthTimeline.antardashaPeriods.length} · प्रत्यंतर: {result.vimshottariBirthTimeline.pratyantardashaPeriods.length} · सूक्ष्म: {result.vimshottariBirthTimeline.sookshmaPeriods.length} · प्राण: {result.vimshottariBirthTimeline.pranaPeriods.length}</p>
          <label style={{display:"block",margin:"12px 0"}}>दशा स्तर
            <select value={dashaLevel} onChange={e=>{setDashaLevel(e.target.value as DashaLevel);setDashaPage(0);}} style={field}>
              <option value="antardashaPeriods">अंतर्दशा</option><option value="pratyantardashaPeriods">प्रत्यंतर दशा</option><option value="sookshmaPeriods">सूक्ष्म दशा</option><option value="pranaPeriods">प्राण दशा</option>
            </select>
          </label>
          <p>{dashaLordLabel[dashaLevel]} के कुल {dashaPeriods.length} रिकॉर्ड · जन्म से प्रारम्भिक महादशा के अंतर्गत</p>
          <p>पृष्ठ {dashaPage+1} / {dashaPageCount} · इस पृष्ठ पर {visibleDashaPeriods.length} रिकॉर्ड (प्रति पृष्ठ {DASHA_PAGE_SIZE})</p>
          <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:10}}><button type="button" onClick={()=>setDashaPage(p=>Math.max(0,p-1))} disabled={dashaPage===0} style={{...button,margin:0,opacity:dashaPage===0?0.5:1}}>पिछला पृष्ठ</button><button type="button" onClick={()=>setDashaPage(p=>Math.min(dashaPageCount-1,p+1))} disabled={dashaPage>=dashaPageCount-1} style={{...button,margin:0,opacity:dashaPage>=dashaPageCount-1?0.5:1}}>अगला पृष्ठ</button><span aria-live="polite">रिकॉर्ड {(dashaPage*DASHA_PAGE_SIZE)+1}–{Math.min((dashaPage+1)*DASHA_PAGE_SIZE,dashaPeriods.length)} / {dashaPeriods.length}</span></div>
          <div style={{overflowX:"auto",maxHeight:420,overflowY:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr>{[dashaLordLabel[dashaLevel],"आरम्भ (UTC)","समाप्ति (UTC)"].map(x=><th key={x} style={cell}>{x}</th>)}</tr></thead><tbody>{visibleDashaPeriods.map((p,i)=><tr key={(dashaPage*DASHA_PAGE_SIZE)+i}><td style={cell}>{dashaLordFor(p)}</td><td style={cell}>{p.startUtc.slice(0,10)}</td><td style={cell}>{p.endUtc.slice(0,10)}</td></tr>)}</tbody></table></div>
          <ul>{result.vimshottariBirthTimeline.limitations.map((x,i)=><li key={i}>{x}</li>)}</ul>
        </details>}
      </section>}
      {result.ashtakavarga&&<section style={{marginTop:22,borderTop:"1px solid #e7dccb",paddingTop:16}}>
        <h3 style={{fontSize:20}}>अष्टकवर्ग (Research)</h3>
        <p>सर्वाष्टकवर्ग कुल: <strong>{result.ashtakavarga.sarvaTotal}</strong> · सात ग्रहों की भिन्नाष्टकवर्ग तालिकाएँ नीचे उपलब्ध हैं।</p>
        <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}><thead><tr><th style={cell}>राशि</th><th style={cell}>SAV</th></tr></thead><tbody>{result.ashtakavarga.sarvashtakavarga.map((score,i)=><tr key={i}><td style={cell}>{signNames[i]}</td><td style={cell}>{score}</td></tr>)}</tbody></table></div>
        {Object.entries(result.ashtakavarga.bhinnashtakavarga).map(([planet,scores])=><details key={planet} style={{marginTop:8}}><summary>{planet} BAV · कुल {result.ashtakavarga?.planetTotals[planet]??"—"}</summary><div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6,marginTop:8}}>{scores.map((score,i)=><div key={i} style={{padding:8,background:"#faf7f1",borderRadius:6,fontSize:12}}>{signNames[i]}<br/><strong>{score}</strong></div>)}</div>{result.ashtakavarga?.bhinnashtakavargaByHouseFromLagna?.[planet]&&<><p style={{fontSize:12,color:"#8a6736",marginTop:10}}>लग्न से भाव क्रम में BAV</p><div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:6}}>{result.ashtakavarga.bhinnashtakavargaByHouseFromLagna[planet].map((score,i)=><div key={i} style={{padding:8,background:"#f5f1e8",borderRadius:6,fontSize:12}}>भाव {i+1}<br/><strong>{score}</strong></div>)}</div></>}</details>)}
        <ul>{result.ashtakavarga.limitations.map((x,i)=><li key={i}>{x}</li>)}</ul>
      </section>}
      <button onClick={()=>window.print()} style={button}>प्रिंट / PDF में सेव करें</button>
      {result.limitations?.length ? <ul>{result.limitations.map((x,i)=><li key={i}>{x}</li>)}</ul>:null}
    </section>}
  </main>;
}
const field:React.CSSProperties={display:"block",width:"100%",padding:12,marginTop:6,border:"1px solid #d9cdbb",borderRadius:8,background:"white",fontSize:16};
const button:React.CSSProperties={margin:"14px 0",padding:"12px 22px",border:0,borderRadius:9,background:"#6e4b2f",color:"white",fontWeight:700,cursor:"pointer"};
const placeButton:React.CSSProperties={padding:12,border:"1px solid #e7dccb",borderRadius:8,background:"#fff",color:"#30251e",cursor:"pointer"};
const cell:React.CSSProperties={padding:10,borderBottom:"1px solid #e7dccb",textAlign:"left",whiteSpace:"nowrap"};
