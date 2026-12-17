export type CmsSection = {
  id: string;
  key: string;
  type: string;
  content: Record<string, unknown>;
  sortOrder: number;
};
export type CmsPageData = {
  slug: string;
  title: string;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  sections: CmsSection[];
};

function value(content: Record<string, unknown>, key: string): string {
  const item = content[key];
  return typeof item === "string" ? item : "";
}

function safeHref(input: string): string {
  return input.startsWith("/") && !input.startsWith("//") ? input : "#";
}

export async function CmsPageView({ page }: { page: CmsPageData }) {
  const base = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  let menuItems: { id: string; label: string; href: string; parentId: string | null }[] = [];
  if (base) {
    try {
      const response = await fetch(`${base.replace(/\/$/, "")}/website/menus/main?locale=hi`, { cache: "no-store" });
      if (response.ok) { const menu = await response.json(); menuItems = Array.isArray(menu.items) ? menu.items : []; }
    } catch { menuItems = []; }
  }
  return (
    <main className="cms-public-page">
      <header className="site-header">
        <a className="brand" href="/" aria-label="कर्म फल ज्योतिष होम">
          <span className="brand-mark" aria-hidden="true">ॐ</span>
          <span><strong>कर्म फल ज्योतिष</strong><small>KARMA PHAL JYOTISH</small></span>
        </a>
        <nav aria-label="मुख्य नेविगेशन">
          {menuItems.length ? menuItems.filter(item => !item.parentId).map(item => <div className="cms-nav-item" key={item.id}><a href={safeHref(item.href)}>{item.label}</a>{menuItems.some(child => child.parentId === item.id) ? <div className="cms-submenu">{menuItems.filter(child => child.parentId === item.id).map(child => <a key={child.id} href={safeHref(child.href)}>{child.label}</a>)}</div> : null}</div>) : <><a href="/">होम</a><a href="/login">ग्राहक लॉगिन</a></>}
          {!menuItems.some(item => item.href === "/kundli") ? <a href="/kundli">जन्म कुंडली</a> : null}
          {!menuItems.some(item => item.href === "/panchang") ? <a href="/panchang">दैनिक पंचांग</a> : null}
        </nav>
      </header>
      <article className="cms-page-content">
        <header className="cms-page-heading">
          <p className="eyebrow">कर्म फल ज्योतिष</p>
          <h1>{page.title}</h1>
          {page.description ? <p className="hero-copy">{page.description}</p> : null}
        </header>
        {page.sections.map((section) => {
          const content = section.content ?? {};
          const heading = value(content, "heading") || value(content, "title");
          const description = value(content, "description") || value(content, "body");
          const eyebrow = value(content, "eyebrow");
          const ctaLabel = value(content, "ctaLabel");
          const ctaHref = safeHref(value(content, "ctaHref"));
          const items = Array.isArray(content.items) ? content.items.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item)) : [];
          return (
            <section className={section.type === "hero" ? "cms-section cms-hero" : "cms-section"} key={section.id}>
              {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
              {heading ? <h2>{heading}</h2> : null}
              {description ? <p>{description}</p> : null}
              {items.length ? <div className="service-grid">{items.map((item, index) => {
                const title = typeof item.title === "string" ? item.title : "";
                const text = typeof item.description === "string" ? item.description : "";
                const href = typeof item.href === "string" ? safeHref(item.href) : "";
                return <article className="service-card" key={index}><h3>{title}</h3>{text ? <p>{text}</p> : null}{href ? <a className="card-link" href={href}>और जानें ↗</a> : null}</article>;
              })}</div> : null}
              {ctaLabel ? <a className="primary-button" href={ctaHref}>{ctaLabel}</a> : null}
            </section>
          );
        })}
      </article>
      <footer className="site-footer"><span>© {new Date().getFullYear()} कर्म फल ज्योतिष</span><span>श्रद्धा के साथ, जिम्मेदारी से।</span></footer>
    </main>
  );
}
