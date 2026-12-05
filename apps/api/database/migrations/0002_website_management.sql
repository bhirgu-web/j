-- Website presentation and CMS foundation.
-- Run after 0001_core.sql on the dedicated Karma Phal Jyotish database.

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_themes (
  code text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_theme_activation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  theme_code text NOT NULL REFERENCES site_themes(code) ON DELETE RESTRICT,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_features (
  feature_key text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_enabled boolean NOT NULL DEFAULT false,
  is_visible boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cms_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cms_page_translations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
  locale text NOT NULL CHECK (locale IN ('hi', 'en')),
  title text NOT NULL,
  description text,
  seo_title text,
  seo_description text,
  UNIQUE (page_id, locale)
);

CREATE TABLE IF NOT EXISTS cms_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES cms_pages(id) ON DELETE CASCADE,
  section_key text NOT NULL,
  section_type text NOT NULL,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, section_key)
);

CREATE TABLE IF NOT EXISTS navigation_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_key text NOT NULL UNIQUE,
  name text NOT NULL,
  is_visible boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS navigation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES navigation_menus(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES navigation_items(id) ON DELETE CASCADE,
  label text NOT NULL,
  href text NOT NULL,
  locale text NOT NULL DEFAULT 'hi' CHECK (locale IN ('hi', 'en')),
  is_visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS cms_sections_page_order_idx ON cms_sections(page_id, sort_order);
CREATE INDEX IF NOT EXISTS navigation_items_menu_order_idx ON navigation_items(menu_id, sort_order);

INSERT INTO site_themes (code, name, description) VALUES
  ('traditional', 'Premium Traditional', 'Traditional temple-inspired visual identity with saffron, cream and gold.'),
  ('modern', 'Modern Technology', 'Clean contemporary interface with digital-first visual language.'),
  ('hybrid', 'Premium + Modern Hybrid', 'A balanced blend of Indian heritage and modern usability.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO site_theme_activation (singleton, theme_code)
VALUES (true, 'hybrid')
ON CONFLICT (singleton) DO NOTHING;

INSERT INTO site_features (feature_key, name, description, is_enabled, is_visible, sort_order) VALUES
  ('jyotish', 'ज्योतिष परामर्श', 'Verified astrologer consultations.', true, true, 10),
  ('kundli_manual', 'विशेषज्ञ कुंडली अध्ययन', 'Expert-led/manual Kundli reading in Phase 1.', true, true, 20),
  ('muhurat', 'मुहूर्त परामर्श', 'Personal Muhurat consultation.', true, true, 30),
  ('puja_consultation', 'ऑनलाइन पूजा परामर्श', 'Online puja consultation.', true, true, 40),
  ('puja_bookings', 'पूजा एवं पाठ बुकिंग', 'Bookings only where verified pandits are available.', true, true, 50),
  ('panchang', 'पंचांग', 'Panchang tools planned for Phase 2.', false, false, 60),
  ('dharmik_store', 'धार्मिक स्टोर', 'Dharmic products planned for a later phase.', false, false, 70),
  ('academy', 'आध्यात्मिक अकादमी', 'Courses planned for a later phase.', false, false, 80)
ON CONFLICT (feature_key) DO NOTHING;
