"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Menu = { menu_key: string; name: string; is_visible: boolean; items: { id: string; parentId: string | null; locale: string; label: string; href: string; isVisible: boolean; sortOrder: number }[] };

export default function NavigationEditorPage() {
  const router = useRouter();
  const [menus, setMenus] = useState<Menu[]>([]);
  const [key, setKey] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newName, setNewName] = useState("");
  const [name, setName] = useState("");
  const [visible, setVisible] = useState(true);
  const [items, setItems] = useState("[]");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function api(path: string, init?: RequestInit) {
    const response = await fetch("/api/admin" + path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) router.replace("/login");
    if (!response.ok) throw new Error(data.message ?? "अनुरोध पूरा नहीं हुआ।");
    return data;
  }
  async function load() {
    const rows = await api("/website/menus") as Menu[];
    setMenus(rows);
    if (!key && rows[0]) setKey(rows[0].menu_key);
  }
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "Menu लोड नहीं हुआ।")); }, []);
  useEffect(() => {
    const menu = menus.find(item => item.menu_key === key);
    if (menu) { setName(menu.name); setVisible(menu.is_visible); setItems(JSON.stringify(menu.items, null, 2)); }
  }, [key, menus]);

  async function createMenu() {
    setBusy(true); setError(""); setNotice("");
    try {
      if (!/^[a-z][a-z0-9_-]{1,40}$/.test(newKey.trim()) || !newName.trim()) throw new Error("Menu key और नाम सही भरें।");
      await api("/website/menus/" + newKey.trim(), { method: "PUT", body: JSON.stringify({ name: newName.trim(), isVisible: true, items: [] }) });
      setNotice("नया menu बन गया।"); setNewKey(""); setNewName(""); await load(); setKey(newKey.trim());
    } catch (e) { setError(e instanceof Error ? e.message : "Menu नहीं बना।"); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true); setError(""); setNotice("");
    try {
      const parsed = JSON.parse(items);
      if (!Array.isArray(parsed)) throw new Error("Items JSON array होना चाहिए।");
      const result = await api("/website/menus/" + key, { method: "PUT", body: JSON.stringify({ name, isVisible: visible, items: parsed }) });
      setNotice(`Menu सुरक्षित। ${result.savedCount} items सेव हुए।`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Menu सेव नहीं हुआ।"); }
    finally { setBusy(false); }
  }

  return <main className="admin-shell">
    <aside className="admin-sidebar"><a className="admin-brand" href="/">ॐ <span>कर्म फल ज्योतिष<small>CONTENT MANAGEMENT</small></span></a><div className="admin-side-label">WORKSPACE</div><a href="/cms">← CMS Pages</a><a className="admin-side-active" href="/cms/navigation">Navigation Menus</a></aside>
    <section className="admin-main">
      <header className="admin-topbar"><div><span className="admin-eyebrow">CONTENT MANAGEMENT</span><h1>Navigation Menus</h1></div><a className="admin-ghost" href="/cms">CMS Pages</a></header>
      {error ? <p className="admin-error admin-alert">{error}</p> : null}{notice ? <p className="admin-success">{notice}</p> : null}
      <div className="admin-panel">
        <h2>नया Menu बनाएँ</h2>
        <div className="admin-grid-two"><label>Menu Key<input value={newKey} onChange={e => setNewKey(e.target.value)} placeholder="footer_secondary" maxLength={40} /></label><label>Menu Name<input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Footer Secondary" maxLength={100} /></label></div>
        <button className="admin-primary" disabled={busy} onClick={() => void createMenu()}>Create Menu</button>
        <hr />
        <label>मौजूदा Menu चुनें<select value={key} onChange={e => setKey(e.target.value)}>{menus.map(menu => <option key={menu.menu_key} value={menu.menu_key}>{menu.name} ({menu.menu_key})</option>)}</select></label>
        {key ? <>
          <label>Menu Name<input value={name} onChange={e => setName(e.target.value)} maxLength={100} /></label>
          <label><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} /> Public menu visible</label>
          <label>Menu Items (JSON)<small>हर item में locale hi/en, label, internal href (जैसे /login), sortOrder, isVisible रखें। Existing submenu के लिए parentId में parent item UUID दें। नई parent item पहले सेव करें, फिर submenu जोड़ें। Omitted items delete नहीं होंगे; वे hidden हो जाएँगे।</small><textarea className="cms-json-editor" rows={22} value={items} onChange={e => setItems(e.target.value)} spellCheck={false} /></label>
          <button className="admin-primary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save Menu"}</button>
        </> : <p className="admin-muted">Menu अभी उपलब्ध नहीं है। Database seed migration लागू होने के बाद यहाँ दिखेगा।</p>}
      </div>
    </section>
  </main>;
}
