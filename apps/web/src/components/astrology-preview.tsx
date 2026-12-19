"use client";
import { FormEvent, useState } from "react";

type Mode = "kundli" | "panchang";
type Place = { id: string; displayLabel: string; timeZone: string; countryCode: string };
export function AstrologyPreview({ mode }: { mode: Mode }) {
  const [query, setQuery] = useState("");
  const [jatakName, setJatakName] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [date, setDate] = useState(() => { const today = new Date(); return `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`; });
  const [time, setTime] = useState("12:00");
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<unknown>(null);
  const [chartStyle, setChartStyle] = useState<"northIndian" | "southIndian">("northIndian");

  async function searchPlaces() {
    setLoadingPlaces(true); setError(""); setPlaces([]); setPlace(null);
    try {
      const response = await fetch(`/api/birth-locations/search?q=${encodeURIComponent(query)}&countryCode=IN&limit=10`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "जन्म स्थान खोजा नहीं जा सका।");
      setPlaces(Array.isArray(data.results) ? data.results : []);
      if (!data.results?.length) setError("कोई सत्यापित स्थान नहीं मिला। दूसरा नाम लिखें।");
    } catch (e) { setError(e instanceof Error ? e.message : "स्थान खोजने में समस्या हुई।"); }
    finally { setLoadingPlaces(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setResult(null);
    try {
      if (!place) throw new Error("पहले सूची से सत्यापित जन्म स्थान चुनें।");
      const response = mode === "kundli"
        ? await fetch("/api/customer/kundli/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ birthPlaceId: place.id, jatakName: jatakName.trim(), localDate: date, localTime: time }) })
        : await fetch(`/api/panchang/preview?birthPlaceId=${encodeURIComponent(place.id)}&localDate=${encodeURIComponent(date)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "गणना preview उपलब्ध नहीं है।");
      setResult(data);
    } catch (e) { setError(e instanceof Error ? e.message : "गणना नहीं हो सकी।"); }
    finally { setLoading(false); }
  }

  const title = mode === "kundli" ? "जन्म कुंडली preview" : "दैनिक पंचांग preview";
  return <main className="astrology-page">
    <section className="astrology-card">
      <p className="astrology-eyebrow">कर्म फल ज्योतिष • गणना प्रयोगशाला</p>
      <h1>{title}</h1>
      <p className="astrology-intro">{mode === "kundli" ? "जन्म तिथि, सही स्थानीय समय और सत्यापित जन्म स्थान चुनें।" : "दिनांक और सत्यापित स्थान चुनकर स्थानीय सूर्योदय के अनुसार पंचांग देखें।"}</p>
      <form onSubmit={submit} className="astrology-form">
        <label htmlFor={`${mode}-place`}>जन्म स्थान / शहर</label>
        <div className="astrology-search-row">
          <input id={`${mode}-place`} value={query} onChange={e=>{setQuery(e.target.value);setPlace(null);setResult(null);}} placeholder="जैसे Jaipur, Varanasi, Delhi" minLength={2} required />
          <button type="button" onClick={searchPlaces} disabled={loadingPlaces || query.trim().length<2}>{loadingPlaces ? "खोज रहे हैं…" : "खोजें"}</button>
        </div>
        {places.length>0 && <div className="astrology-place-list" role="listbox" aria-label="सत्यापित स्थान">
          {places.map(item=><button type="button" key={item.id} className={place?.id===item.id?"selected":""} onClick={()=>{setPlace(item);setPlaces([]);setQuery(item.displayLabel);}}>{item.displayLabel}<small>{item.timeZone}</small></button>)}
        </div>}
        {place && <p className="astrology-selected">चुना गया स्थान: {place.displayLabel} · {place.timeZone}</p>}
        {mode === "kundli" && <div><label htmlFor="kundli-jatak-name">जातक का नाम</label><input id="kundli-jatak-name" value={jatakName} onChange={e=>setJatakName(e.target.value)} maxLength={100} autoComplete="name" required /></div>}
        <div className="astrology-fields">
          <div><label htmlFor={`${mode}-date`}>{mode==="kundli"?"जन्म तिथि":"पंचांग दिनांक"}</label><input id={`${mode}-date`} type="date" value={date} onChange={e=>setDate(e.target.value)} required /></div>
          {mode==="kundli" && <div><label htmlFor="kundli-time">जन्म का स्थानीय समय</label><input id="kundli-time" type="time" value={time} onChange={e=>setTime(e.target.value)} required /></div>}
        </div>
        <button className="astrology-submit" type="submit" disabled={loading || !place}>{loading ? "गणना हो रही है…" : mode==="kundli"?"कुंडली preview बनाएँ":"पंचांग देखें"}</button>
      </form>
      {error && <p className="astrology-error" role="alert">{error}</p>}
      {result!==null && <section className="astrology-result" aria-live="polite">
        <h2>गणना परिणाम</h2>
        <p className="astrology-research-label">Research-only preview · प्रमाणित ज्योतिषीय रिपोर्ट नहीं</p>
        {mode === "panchang" ? (() => {
          const data = result as {
            sunrise?: { localTime?: string; utcInstant?: string } | null;
            sunset?: { localTime?: string; utcInstant?: string } | null;
            daylightDurationMinutes?: number | null;
            varaAtSunrise?: { name?: string; nameHi?: string; ordinal?: number } | null;
            tithiAtSunrise?: { paksha?: string; number?: number; name?: string } | null;
            tithiBoundaries?: { tithiStart?: { localDateTime?: string }; tithiEnd?: { localDateTime?: string }; durationMinutes?: number } | null;
            karanaAtSunrise?: { name?: string; ordinal?: number } | null;
            yogaAtSunrise?: { name?: string; ordinal?: number } | null;
            nakshatraAtSunrise?: { nakshatra?: string; pada?: number; sign?: { nameHi?: string } } | null;
            limitations?: string[];
            tithiTransitions?: {
              initial?: { paksha?: string; name?: string; number?: number };
              transitions?: Array<{ localDateTime?: string; fromPaksha?: string; fromName?: string; toPaksha?: string; toName?: string }>;
            } | null;
            limbTransitions?: {
              karana?: { initialName?: string; transitions?: Array<{ localDateTime?: string; fromName?: string; toName?: string }> };
              yoga?: { initialName?: string; transitions?: Array<{ localDateTime?: string; fromName?: string; toName?: string }> };
              nakshatra?: { initialName?: string; transitions?: Array<{ localDateTime?: string; fromName?: string; toName?: string }> };
            } | null;
            nextSunrise?: { localTime?: string } | null;
          };
          const timelines = [
            { key: "karana", label: "करण", data: data.limbTransitions?.karana },
            { key: "yoga", label: "नित्य योग", data: data.limbTransitions?.yoga },
            { key: "nakshatra", label: "नक्षत्र", data: data.limbTransitions?.nakshatra },
          ] as const;
          return <div className="astrology-panchang-results">
            <div className="astrology-result-grid">
              <article className="astrology-result-tile"><span>वार</span><strong>{data.varaAtSunrise?.nameHi || data.varaAtSunrise?.name || "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>सूर्योदय</span><strong>{data.sunrise?.localTime || "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>सूर्यास्त</span><strong>{data.sunset?.localTime || "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>दिनमान</span><strong>{typeof data.daylightDurationMinutes === "number" ? `${Math.floor(data.daylightDurationMinutes / 60)} घं ${Math.round(data.daylightDurationMinutes % 60)} मि` : "—"}</strong></article>
              <article className="astrology-result-tile"><span>अगला सूर्योदय</span><strong>{data.nextSunrise?.localTime || "—"}</strong></article>
              <article className="astrology-result-tile"><span>तिथि</span><strong>{data.tithiAtSunrise ? `${data.tithiAtSunrise.paksha} ${data.tithiAtSunrise.name}` : "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>करण</span><strong>{data.karanaAtSunrise?.name || "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>नित्य योग</span><strong>{data.yogaAtSunrise?.name || "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>नक्षत्र</span><strong>{data.nakshatraAtSunrise ? `${data.nakshatraAtSunrise.nakshatra} · पद ${data.nakshatraAtSunrise.pada}` : "उपलब्ध नहीं"}</strong></article>
              <article className="astrology-result-tile"><span>तिथि प्रारंभ</span><strong>{data.tithiBoundaries?.tithiStart?.localDateTime || "—"}</strong></article>
              <article className="astrology-result-tile"><span>तिथि समाप्त</span><strong>{data.tithiBoundaries?.tithiEnd?.localDateTime || "—"}</strong></article>
            </div>
            {(data.tithiTransitions || data.limbTransitions) && <section className="astrology-limb-timelines">
              <h3>सूर्योदय से अगले सूर्योदय तक परिवर्तन</h3>
              {data.tithiTransitions && <article className="astrology-limb-timeline">
                <h4>तिथि</h4>
                <p>सूर्योदय पर: <strong>{data.tithiTransitions.initial?.paksha || "—"} {data.tithiTransitions.initial?.name || "—"}</strong></p>
                {data.tithiTransitions.transitions?.length ? <ol>
                  {data.tithiTransitions.transitions.map((transition, index) => <li key={`tithi-${index}`}>
                    <time>{transition.localDateTime || "समय अनुपलब्ध"}</time>
                    <span>{transition.fromPaksha || "—"} {transition.fromName || "—"} → {transition.toPaksha || "—"} {transition.toName || "—"}</span>
                  </li>)}
                </ol> : <p className="astrology-timeline-empty">इस अवधि में तिथि परिवर्तन नहीं है।</p>}
              </article>}
              {timelines.map(timeline => <article className="astrology-limb-timeline" key={timeline.key}>
                <h4>{timeline.label}</h4>
                <p>सूर्योदय पर: <strong>{timeline.data?.initialName || "—"}</strong></p>
                {timeline.data?.transitions?.length ? <ol>
                  {timeline.data.transitions.map((transition, index) => <li key={`${timeline.key}-${index}`}>
                    <time>{transition.localDateTime || "समय अनुपलब्ध"}</time>
                    <span>{transition.fromName || "—"} → {transition.toName || "—"}</span>
                  </li>)}
                </ol> : <p className="astrology-timeline-empty">इस अवधि में कोई परिवर्तन दर्ज नहीं है।</p>}
              </article>)}
            </section>}
            {data.limitations?.length ? <section className="astrology-panchang-limitations" aria-label="पंचांग गणना की सीमाएँ">
              <h3>गणना की सीमाएँ और अधूरे भाग</h3>
              <ul>{data.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul>
            </section> : null}
          </div>;
        })() : (() => {
          const data = result as {
            birth?: { localDate?: string; localTime?: string; timeZone?: string; place?: { displayLabel?: string } };
            kundli?: {
              ascendant?: { sign?: { nameHi?: string; nameEn?: string }; degreesInSign?: number; nakshatra?: string; pada?: number };
              planets?: Array<{ body?: string; sign?: { nameHi?: string; nameEn?: string }; degreesInSign?: number; nakshatra?: string; pada?: number; wholeSignHouse?: number; motion?: string }>;
              tithi?: { paksha?: string; name?: string; number?: number };
              chartLayouts?: {
                northIndian?: { version?: string; cells?: Array<{ cellIndex: number; houseNumber: number; signIndex: number; placements: Array<{ id: string; signIndex: number; longitudeDegrees: number }> }> };
                southIndian?: { version?: string; cells?: Array<{ cellIndex: number; houseNumber: number; signIndex: number; placements: Array<{ id: string; signIndex: number; longitudeDegrees: number }> }> };
              };
              settings?: { ayanamsha?: string; houseSystem?: string };
              divisionalCharts?: { navamsa?: { algorithm?: string; ascendantSignIndex?: number; planets?: Array<{ body?: string; signIndex?: number; part?: number; degreesInSign?: number }> } };
            };
          };
          const k = data.kundli;
          const rashiNames = ["मेष","वृषभ","मिथुन","कर्क","सिंह","कन्या","तुला","वृश्चिक","धनु","मकर","कुंभ","मीन"];
          const d9 = k?.divisionalCharts?.navamsa;
          const chartLayout = k?.chartLayouts?.[chartStyle];
          return <div className="astrology-kundli-results">
            <p className="astrology-selected">{data.birth?.localDate} · {data.birth?.localTime} · {data.birth?.place?.displayLabel} ({data.birth?.timeZone})</p>
            <article className="astrology-result-tile astrology-lagna"><span>लग्न</span><strong>{k?.ascendant?.sign?.nameHi || "—"}</strong><small>{k?.ascendant?.nakshatra || "—"} · पद {k?.ascendant?.pada ?? "—"}</small></article>
            <article className="astrology-result-tile"><span>जन्म तिथि</span><strong>{k?.tithi ? `${k.tithi.paksha} ${k.tithi.name}` : "—"}</strong></article>
            <h3>ग्रह स्थिति · राशि और भाव</h3>
            <div className="astrology-planet-table">
              <div className="astrology-planet-row astrology-planet-head"><span>ग्रह</span><span>राशि</span><span>अंश</span><span>भाव</span></div>
              {k?.planets?.map((planet,index)=><div className="astrology-planet-row" key={planet.body || index}>
                <span>{planet.body}</span><span>{planet.sign?.nameHi || "—"}</span><span>{typeof planet.degreesInSign==="number"?planet.degreesInSign.toFixed(2)+"°":"—"}</span><span>{planet.wholeSignHouse ?? "—"}</span>
              </div>)}
            </div>
            <section className="astrology-chart-section" aria-label="राशि कुंडली">
              <div className="astrology-chart-heading">
                <h3>राशि कुंडली · D1</h3>
                <div className="astrology-chart-switch" role="group" aria-label="कुंडली शैली">
                  <button type="button" aria-pressed={chartStyle === "northIndian"} onClick={() => setChartStyle("northIndian")}>उत्तर भारतीय</button>
                  <button type="button" aria-pressed={chartStyle === "southIndian"} onClick={() => setChartStyle("southIndian")}>दक्षिण भारतीय</button>
                </div>
              </div>
              {chartLayout?.cells?.length ? <div className={`astrology-chart-grid ${chartStyle === "northIndian" ? "north" : "south"}`}>
                {chartLayout.cells.map(cell => <article className={`astrology-chart-cell ${cell.houseNumber === 0 ? "empty" : ""}`} key={cell.cellIndex}>
                  {cell.houseNumber > 0 && <><span className="astrology-chart-sign">{rashiNames[cell.signIndex] || "—"}</span><small>भाव {cell.houseNumber}</small>
                    <div className="astrology-chart-placements">{cell.placements.map(item => <span key={item.id}>{item.id.toLowerCase() === "lagna" ? "लग्न" : ({ sun: "सूर्य", moon: "चंद्र", mercury: "बुध", venus: "शुक्र", mars: "मंगल", jupiter: "गुरु", saturn: "शनि", rahu: "राहु", ketu: "केतु" } as Record<string, string>)[item.id.toLowerCase()] || item.id}</span>)}</div></>}
                </article>)}
              </div> : <p className="astrology-selected">इस API version में राशि चार्ट layout उपलब्ध नहीं है।</p>}
            </section>
            <h3>नवांश कुंडली · D9</h3>
            <p className="astrology-selected">लग्न: {typeof d9?.ascendantSignIndex === "number" ? rashiNames[d9.ascendantSignIndex] || "—" : "—"} · गणना पद्धति: {d9?.algorithm || "—"}</p>
            <div className="astrology-planet-table astrology-d9-table">
              <div className="astrology-d9-row astrology-planet-head"><span>ग्रह</span><span>नवांश राशि</span><span>नवांश अंश</span></div>
              {d9?.planets?.map((planet,index)=><div className="astrology-d9-row" key={planet.body || index}>
                <span>{planet.body || "—"}</span><span>{typeof planet.signIndex === "number" ? rashiNames[planet.signIndex] || "—" : "—"}</span><span>{typeof planet.degreesInSign === "number" ? planet.degreesInSign.toFixed(2) + "°" : "—"}</span>
              </div>)}
            </div>
            {!d9 && <p className="astrology-selected">इस API version में D9 डेटा उपलब्ध नहीं है।</p>}
            <p className="astrology-selected">अयनांश: {k?.settings?.ayanamsha || "—"} · भाव पद्धति: {k?.settings?.houseSystem || "—"}</p>
          </div>;
        })()}
      </section>}
      <p className="astrology-disclaimer">यह staging research preview है। परिणामों को production prediction या भुगतान वाली ज्योतिषीय रिपोर्ट के रूप में उपयोग न करें। Kundli preview के लिए ग्राहक लॉगिन आवश्यक है।</p>
      <a href="/" className="astrology-back">← मुख्य वेबसाइट</a>
    </section>
  </main>;
}
