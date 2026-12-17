import { CmsPageView, type CmsPageData } from "../components/cms-page";
const offerings = [
  {
    featureKey: "jyotish",
    number: "01",
    title: "ज्योतिष परामर्श",
    description: "सत्यापित ज्योतिषाचार्यों से व्यक्तिगत मार्गदर्शन और परामर्श।",
    phase: "Phase 1",
  },
  {
    featureKey: "kundli_manual",
    number: "02",
    title: "विशेषज्ञ कुंडली अध्ययन",
    description: "अनुभवी विशेषज्ञ द्वारा जन्म विवरण के आधार पर कुंडली का अध्ययन।",
    phase: "Phase 1",
  },
  {
    featureKey: "muhurat",
    number: "03",
    title: "मुहूर्त परामर्श",
    description: "विवाह, गृह प्रवेश और महत्वपूर्ण कार्यों के लिए विशेषज्ञ सलाह।",
    phase: "Phase 1",
  },
  {
    featureKey: "puja_consultation",
    number: "04",
    title: "ऑनलाइन पूजा परामर्श",
    description: "पूजा-विधि और आवश्यक तैयारियों के लिए ऑनलाइन मार्गदर्शन।",
    phase: "Phase 1",
  },
  {
    featureKey: "puja_bookings",
    number: "05",
    title: "पूजा एवं पाठ बुकिंग",
    description: "केवल वहाँ बुकिंग जहाँ सत्यापित पंडित की उपलब्धता सुनिश्चित हो।",
    phase: "Phase 1",
  },
];

async function getVisibleFeatureKeys(): Promise<Set<string>> {
  const base = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) return new Set<string>();
  try {
    const response = await fetch(`${base.endsWith("/") ? base.slice(0, -1) : base}/website/features`, { cache: "no-store" });
    if (!response.ok) return new Set<string>();
    const rows = await response.json();
    return new Set(Array.isArray(rows) ? rows.map((item: { feature_key: string }) => item.feature_key) : []);
  } catch { return new Set<string>(); }
}


async function getPublishedHomePage(): Promise<CmsPageData | null> {
  const base = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) return null;
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/website/pages/home?locale=hi`, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json() as CmsPageData;
  } catch { return null; }
}

export default async function HomePage() {
  const cmsHome = await getPublishedHomePage();
  if (cmsHome) return <CmsPageView page={cmsHome} />;
  const visibleKeys = await getVisibleFeatureKeys();
  const visibleOfferings = offerings.filter((item) => visibleKeys.has(item.featureKey));
  return (
    <main>
      <div className="announcement">
        <span>॥ श्री गणेशाय नमः ॥</span>
        <span>सनातन ज्ञान • परंपरा • जिम्मेदार मार्गदर्शन</span>
      </div>

      <header className="site-header">
        <a className="brand" href="/" aria-label="कर्म फल ज्योतिष होम">
          <span className="brand-mark" aria-hidden="true">ॐ</span>
          <span>
            <strong>कर्म फल ज्योतिष</strong>
            <small>KARMA PHAL JYOTISH</small>
          </span>
        </a>
        <nav aria-label="मुख्य नेविगेशन">
          <a href="#services">सेवाएँ</a>
          <a href="/kundli">जन्म कुंडली</a>
          <a href="/panchang">दैनिक पंचांग</a>
          <a href="/login">ग्राहक लॉगिन</a>
          <a href="#how-it-works">कैसे काम करता है</a>
          <a href="#trust">हमारी प्राथमिकताएँ</a>
          <a className="nav-cta" href="#contact">सहायता</a>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">सनातन परंपरा • ज्ञान • मार्गदर्शन</p>
          <h1>आपके कर्म, आपका मार्ग,<br /><span>आपका भविष्य।</span></h1>
          <p className="hero-copy">
            ज्योतिष परामर्श, विशेषज्ञ कुंडली अध्ययन, शुभ मुहूर्त और पूजा सेवाओं
            के लिए सत्यापित विशेषज्ञों से जुड़ने का एक पारदर्शी मंच।
          </p>
          <div className="hero-actions">
            <a className="primary-button" href="#services">सेवाएँ देखें <span aria-hidden="true">→</span></a>
            <a className="secondary-button" href="#how-it-works">जानें कैसे काम करता है</a>
          </div>
          <p className="availability-note">
            ऑनलाइन सेवाएँ पूरे भारत में। ऑफलाइन सेवाएँ स्थानीय सत्यापित उपलब्धता के अनुसार।
          </p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="mandala">
            <div className="mandala-ring">
              <div className="mandala-core">ॐ</div>
            </div>
          </div>
          <span className="art-caption">धर्म • ज्ञान • कर्म</span>
        </div>
      </section>

      <section className="section-wrap" id="services">
        <div className="section-heading">
          <p className="eyebrow">हमारी सेवाएँ</p>
          <h2>विश्वास के साथ चुनी हुई सेवाएँ</h2>
          <p>हर सेवा की उपलब्धता, शुल्क और प्रक्रिया स्पष्ट रूप से बताई जाएगी।</p>
        </div>
        <div className="service-grid">
          {visibleOfferings.map((item) => (
            <article className="service-card" key={item.number}>
              <div className="service-card-top">
                <span className="service-number">{item.number}</span>
                <span className="phase-tag">{item.phase}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <a className="card-link" href="#contact">जानकारी प्राप्त करें <span aria-hidden="true">↗</span></a>
            </article>
          ))}
        </div>
      </section>

      <section className="process-band" id="how-it-works">
        <p className="eyebrow">सरल और पारदर्शी प्रक्रिया</p>
        <h2>सही सेवा चुनें, स्पष्ट जानकारी पाएँ</h2>
        <div className="process-steps">
          <div><span>१</span><strong>सेवा चुनें</strong><small>अपनी आवश्यकता के अनुसार</small></div>
          <div><span>२</span><strong>विशेषज्ञ से जुड़ें</strong><small>सत्यापन और उपलब्धता के आधार पर</small></div>
          <div><span>३</span><strong>सेवा पूरी करें</strong><small>शुल्क और प्रक्रिया की स्पष्टता के साथ</small></div>
        </div>
      </section>

      <section className="trust-band" id="trust">
        <p className="eyebrow">हमारी प्राथमिकताएँ</p>
        <h2>आस्था के साथ जिम्मेदारी भी</h2>
        <p>विशेषज्ञ सत्यापन • पारदर्शी शुल्क • स्पष्ट उपलब्धता • सुरक्षित भुगतान</p>
      </section>

      <section className="contact-band" id="contact">
        <h2>सहायता और जानकारी</h2>
        <p>सेवाएँ और सहायता चैनल चरणबद्ध तरीके से सक्रिय किए जा रहे हैं।</p>
      </section>

      <footer className="site-footer">
        <span>© {new Date().getFullYear()} कर्म फल ज्योतिष</span>
        <span>श्रद्धा के साथ, जिम्मेदारी से।</span>
      </footer>
    </main>
  );
}
