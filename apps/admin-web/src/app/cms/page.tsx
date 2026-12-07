"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type CmsPage = { id: string; slug: string; status: string; translations: { locale: string; title: string; description: string | null; seo_title: string | null; seo_description: string | null }[] };
type CmsSection = { key: string; type: string; content: Record<string, unknown>; isVisible: boolean; sortOrder: number };

const API = "/api/admin";
const EMPTY_SECTIONS = JSON.stringify([
  { key: "intro", type: "hero", content: { eyebrow: "कर्म फल ज्योतिष", heading: "आपका स्वागत है", description: "अपनी आवश्यकता के अनुसार सही मार्गदर्शन पाएँ।", ctaLabel: "सेवाएँ देखें", ctaHref: "/#services" }, isVisible: true, sortOrder: 10 }
], null, 2);

export default function CmsEditorPage() {
  const router = useRouter();
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [selected, setSelected] = useState("");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState("draft");
  const [titleHi, setTitleHi] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionHi, setDescriptionHi] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");\n  const [seoTitleHi, setSeoTitleHi] = useState("");\n  const [seoDescriptionHi, setSeoDescriptionHi] = useState("");\n  const [seoTitleEn, setSeoTitleEn] = useState("");\n  const [seoDescriptionEn, setSeoDescriptionEn] = useState("");
  const [sectionsText, setSectionsText] = useState(EMPTY_SECTIONS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function api(path: string, init?: RequestInit) {
    const response = await fetch(API + path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) router.replace("/login");
    if (!response.ok) throw new Error(data.message ?? "अनुरोध पूरा नहीं हुआ।");
    return data;
  }

  async function loadPages() {
    const rows = await api("/website/pages") as CmsPage[];
    setPages(rows);
    if (!selected && rows[0]) setSelected(rows[0].id);
  }

  async function loadPage(id: string) {
    const row = await api("/website/pages/" + id);
    setSelected(id); setSlug(row.slug); setStatus(row.status);
    const hi = row.translations.find((item: { locale: string }) => item.locale === "hi");
    const en = row.translations.find((item: { locale: string }) => item.locale === "en");
    setTitleHi(hi?.title ?? ""); setDescriptionHi(hi?.description ?? "");
    setTitleEn(en?.title ?? ""); setDescriptionEn(en?.description ?? "");\n    setSeoTitleHi(hi?.seo_title ?? ""); setSeoDescriptionHi(hi?.seo_description ?? "");\n    setSeoTitleEn(en?.seo_title ?? ""); setSeoDescriptionEn(en?.seo_description ?? "");
    const sections: CmsSection[] = row.sections.map((item: { section_key: string; section_type: string; content: Record<string, unknown>; is_visible: boolean; sort_order: number }) => ({
      key: item.section_key, type: item.section_type, content: item.content, isVisible: item.is_visible, sortOrder: item.sort_order
    }));
    setSectionsText(JSON.stringify(sections, null, 2));
  }

  useEffect(() => { void (async () => { try { await loadPages(); } catch (e) { setError(e instanceof Error ? e.message : "CMS लोड नहीं हुआ।"); } finally { setLoading(false); } })(); }, []);
  useEffect(() => { if (selected) void loadPage(selected).catch(e => setError(e instanceof Error ? e.message : "पेज नहीं खुला।")); }, [selected]);

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      const parsed = JSON.parse(sectionsText);
      if (!Array.isArray(parsed)) throw new Error("Sections का JSON array होना चाहिए।");
      await api("/website/pages/" + selected, { method: "PATCH", body: JSON.stringify({ titleHi, titleEn, descriptionHi, descriptionEn, seoTitleHi, seoDescriptionHi, seoTitleEn, seoDescriptionEn, status }) });
      const result = await api("/website/pages/" + selected + "/sections", { method: "PUT", body: JSON.stringify({ sections: parsed }) });
      setNotice(`पेज और ${result.savedCount} sections सुरक्षित कर दिए गए।`);
      await loadPages();
    } catch (e) { setError(e instanceof Error ? e.message : "CMS सेव नहीं हुआ।"); }
    finally { setSaving(false); }
  }

  return <main className="admin-shell">
    <aside className="admin-sidebar">
      <a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTENT MANAGEMENT</small></span></a>
      <div className="admin-side-label">WORKSPACE</div>
      <a href="/">← Dashboard</a><a className="admin-side-active" href="/cms">Website Content</a>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">CONTENT MANAGEMENT</span><h1>Website CMS Editor</h1></div><div><a className="admin-ghost" href="/cms/navigation">Navigation Menus</a>　<a className="admin-ghost" href="/">Dashboard</a></div></header>
      {error ? <p className="admin-error admin-alert">{error}</p> : null}
      {notice ? <p className="admin-success">{notice}</p> : null}
      {loading ? <p className="admin-muted">CMS लोड हो रहा है…</p> : <div className="admin-panel">
        <label>पेज चुनें<select value={selected} onChange={e => setSelected(e.target.value)}><option value="">पेज चुनें</option>{pages.map(page => <option key={page.id} value={page.id}>{page.slug} · {page.status}</option>)}</select></label>
        {selected ? <>
          <div className="admin-grid-two">
            <label>Slug<input value={slug} readOnly /></label>
            <label>Status<select value={status} onChange={e => setStatus(e.target.value)}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
          </div>
          <div className="admin-grid-two">
            <label>Hindi Title<input value={titleHi} onChange={e => setTitleHi(e.target.value)} maxLength={180} /></label>
            <label>English Title<input value={titleEn} onChange={e => setTitleEn(e.target.value)} maxLength={180} /></label>
          </div>
          <div className="admin-grid-two">
            <label>Hindi Description<textarea value={descriptionHi} onChange={e => setDescriptionHi(e.target.value)} rows={4} maxLength={5000} /></label>
            <label>English Description<textarea value={descriptionEn} onChange={e => setDescriptionEn(e.target.value)} rows={4} maxLength={5000} /></label>
          </div>
          <div className="admin-grid-two">
            <label>Hindi SEO Title<input value={seoTitleHi} onChange={e => setSeoTitleHi(e.target.value)} maxLength={180} /></label>
            <label>English SEO Title<input value={seoTitleEn} onChange={e => setSeoTitleEn(e.target.value)} maxLength={180} /></label>
          </div>
          <div className="admin-grid-two">
            <label>Hindi SEO Description<textarea value={seoDescriptionHi} onChange={e => setSeoDescriptionHi(e.target.value)} rows={3} maxLength={320} /></label>
            <label>English SEO Description<textarea value={seoDescriptionEn} onChange={e => setSeoDescriptionEn(e.target.value)} rows={3} maxLength={320} /></label>
          </div>
          <label>Page Sections (JSON) <small>Allowed types: hero, text, service_grid, image, faq, cta, banner. Content keys: eyebrow, heading/title, description/body, ctaLabel, ctaHref, items.</small><textarea className="cms-json-editor" value={sectionsText} onChange={e => setSectionsText(e.target.value)} rows={18} spellCheck={false} /></label>
          <button className="admin-primary" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save CMS Page"}</button>
        </> : <p className="admin-muted">अभी कोई CMS page नहीं है। Dashboard से पहले page बनाएँ।</p>}
      </div>}
    </section>
  </main>;
}
