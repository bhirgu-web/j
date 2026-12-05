const offerings = [
  {
    title: "ज्योतिष परामर्श",
    description: "अनुभवी और सत्यापित ज्योतिषाचार्यों से व्यक्तिगत परामर्श।",
  },
  {
    title: "कुंडली एवं मुहूर्त",
    description: "विशेषज्ञ द्वारा कुंडली अध्ययन और शुभ मुहूर्त पर मार्गदर्शन।",
  },
  {
    title: "पूजा एवं पाठ",
    description: "उपलब्धता के अनुसार सत्यापित पंडितों से पूजा और पाठ बुक करें।",
  },
];

export default function HomePage() {
  return (
    <main>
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
          <a href="#about">हमारे बारे में</a>
          <a className="nav-cta" href="#contact">संपर्क करें</a>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">सनातन परंपरा • ज्ञान • मार्गदर्शन</p>
          <h1>आस्था और परंपरा के साथ<br /><span>सही मार्गदर्शन की ओर</span></h1>
          <p className="hero-copy">
            ज्योतिष परामर्श, कुंडली अध्ययन, मुहूर्त और पूजा सेवाओं के लिए
            सत्यापित विशेषज्ञों से जुड़ने का एक विश्वसनीय मंच।
          </p>
          <a className="primary-button" href="#services">सेवाएँ देखें <span aria-hidden="true">→</span></a>
          <p className="availability-note">ऑनलाइन सेवाएँ पूरे भारत में। ऑफलाइन सेवाएँ स्थानीय सत्यापित उपलब्धता के अनुसार।</p>
        </div>
        <div className="mandala" aria-hidden="true">
          <div className="mandala-ring"><div className="mandala-core">ॐ</div></div>
        </div>
      </section>

      <section className="services section-wrap" id="services">
        <div className="section-heading">
          <p className="eyebrow">हमारी सेवाएँ</p>
          <h2>परंपरा से जुड़ी सेवाएँ, स्पष्ट जानकारी के साथ</h2>
        </div>
        <div className="service-grid">
          {offerings.map((item, index) => (
            <article className="service-card" key={item.title}>
              <span className="service-number">0{index + 1}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <span className="card-arrow" aria-hidden="true">↗</span>
            </article>
          ))}
        </div>
      </section>

      <section className="trust-band" id="about">
        <p>विश्वास • पारदर्शिता • सत्यापन</p>
        <h2>हर सेवा में स्पष्टता और जिम्मेदारी</h2>
        <span>पंडित सत्यापन, पारदर्शी शुल्क और सेवा उपलब्धता की स्पष्ट जानकारी हमारी प्राथमिकता है।</span>
      </section>

      <section className="trust-band" id="contact">\n        <p>संपर्क एवं सहायता</p>\n        <h2>हमारी सेवाएँ व्यवस्थित रूप से तैयार की जा रही हैं</h2>\n        <span>सेवा बुकिंग और सहायता चैनल सक्रिय होने पर यहाँ आधिकारिक संपर्क विवरण प्रकाशित किए जाएँगे।</span>\n      </section>\n\n      <footer className="site-footer">
        <span>© {new Date().getFullYear()} कर्म फल ज्योतिष</span>
        <span>श्रद्धा के साथ, जिम्मेदारी से।</span>
      </footer>
    </main>
  );
}
