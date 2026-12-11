-- Seed an editable, published Hindi/English home page and safe starter navigation.
-- This migration is forward-only and idempotent. Legal policy pages are not published
-- here because final business/legal wording must be approved by the platform owner.

INSERT INTO cms_pages (slug, status)
VALUES ('home', 'published')
ON CONFLICT (slug) DO NOTHING;

WITH home AS (SELECT id FROM cms_pages WHERE slug='home')
INSERT INTO cms_page_translations (page_id, locale, title, description, seo_title, seo_description)
SELECT home.id, seed.locale, seed.title, seed.description, seed.seo_title, seed.seo_description
FROM home
CROSS JOIN (VALUES
  ('hi', 'कर्म फल ज्योतिष', 'ज्योतिष परामर्श, कुंडली अध्ययन, शुभ मुहूर्त और सनातन परंपरा से जुड़ी सेवाओं के लिए एक पारदर्शी मंच।', 'कर्म फल ज्योतिष | विश्वसनीय ज्योतिष मार्गदर्शन', 'सत्यापित विशेषज्ञों से ज्योतिष परामर्श और कुंडली मार्गदर्शन।'),
  ('en', 'Karma Phal Jyotish', 'A transparent platform for astrology consultations, Kundli readings, auspicious timing and Sanatan services.', 'Karma Phal Jyotish | Responsible Astrology Guidance', 'Astrology consultations and Kundli guidance from verified practitioners.')
) AS seed(locale,title,description,seo_title,seo_description)
ON CONFLICT (page_id, locale) DO NOTHING;

WITH home AS (SELECT id FROM cms_pages WHERE slug='home')
INSERT INTO cms_sections (page_id, section_key, section_type, content, is_visible, sort_order)
SELECT home.id, 'welcome', 'hero',
  '{"eyebrow":"सनातन परंपरा • ज्ञान • मार्गदर्शन","heading":"आपके कर्म, आपका मार्ग, आपका भविष्य।","description":"ज्योतिष परामर्श, विशेषज्ञ कुंडली अध्ययन, शुभ मुहूर्त और पूजा सेवाओं के लिए सत्यापित विशेषज्ञों से जुड़ने का एक पारदर्शी मंच।","ctaLabel":"सेवाएँ देखें","ctaHref":"/#services"}'::jsonb,
  true, 10
FROM home
ON CONFLICT (page_id, section_key) DO NOTHING;

INSERT INTO navigation_menus (menu_key, name, is_visible)
VALUES ('main', 'Main Navigation', true), ('footer', 'Footer Navigation', true)
ON CONFLICT (menu_key) DO NOTHING;

WITH menu AS (SELECT id FROM navigation_menus WHERE menu_key='main'),
items(locale,label,href,sort_order) AS (VALUES
  ('hi','होम','/',10),('hi','सेवाएँ','/#services',20),('hi','कैसे काम करता है','/#how-it-works',30),('hi','सहायता','/#contact',40),('hi','ग्राहक लॉगिन','/login',50),
  ('en','Home','/',10),('en','Services','/#services',20),('en','How it works','/#how-it-works',30),('en','Support','/#contact',40),('en','Customer Login','/login',50)
)
INSERT INTO navigation_items(menu_id,locale,label,href,is_visible,sort_order)
SELECT menu.id,items.locale,items.label,items.href,true,items.sort_order
FROM menu CROSS JOIN items
WHERE NOT EXISTS (
  SELECT 1 FROM navigation_items existing
  WHERE existing.menu_id=menu.id AND existing.locale=items.locale AND existing.href=items.href
);

WITH menu AS (SELECT id FROM navigation_menus WHERE menu_key='footer'),
items(locale,label,href,sort_order) AS (VALUES
  ('hi','होम','/',10),('hi','ग्राहक लॉगिन','/login',20),
  ('en','Home','/',10),('en','Customer Login','/login',20)
)
INSERT INTO navigation_items(menu_id,locale,label,href,is_visible,sort_order)
SELECT menu.id,items.locale,items.label,items.href,true,items.sort_order
FROM menu CROSS JOIN items
WHERE NOT EXISTS (
  SELECT 1 FROM navigation_items existing
  WHERE existing.menu_id=menu.id AND existing.locale=items.locale AND existing.href=items.href
);
