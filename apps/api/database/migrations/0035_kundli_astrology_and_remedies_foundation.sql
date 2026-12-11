-- Kundli calculation and remedies knowledge foundation.
-- Forward-only, idempotent. Birth details and personal predictions must be encrypted
-- by the application before persistence; never store plaintext birth data in JSONB.

INSERT INTO roles (code, label)
VALUES ('jyotishi', 'Jyotishi / Astrologer')
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, label, description) VALUES
 ('kundli:read', 'Read Kundli', 'Read Kundli records and calculation outputs permitted to the signed-in role.'),
 ('kundli:compare', 'Compare astrology systems', 'Run and compare multiple astrology systems for authorized professional roles.'),
 ('kundli:manage', 'Manage Kundli calculations', 'Manage calculation settings and approved calculation engines.'),
 ('remedies:read', 'Read remedies library', 'Read the professional remedies knowledge library.'),
 ('remedies:propose', 'Propose remedies', 'Create draft remedies or propose changes for review.'),
 ('remedies:manage', 'Manage remedies', 'Create and edit remedy catalogue entries.'),
 ('remedies:approve', 'Approve remedies', 'Verify source, safety and tradition metadata before publication.'),
 ('remedies:publish', 'Publish remedies', 'Publish approved remedies to customer-facing recommendations.')
ON CONFLICT (code) DO NOTHING;

-- Pandits and Jyotishis can use comparative mode for professional work.
INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('pandit', 'jyotishi')
  AND p.code IN ('kundli:read','kundli:compare','remedies:read','remedies:propose')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r CROSS JOIN permissions p
WHERE r.code = 'admin'
  AND p.code IN ('kundli:read','kundli:compare','kundli:manage','remedies:read','remedies:propose','remedies:manage','remedies:approve','remedies:publish')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM roles r CROSS JOIN permissions p
WHERE r.code = 'super_admin'
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS astrology_systems (
  code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  title_hi text NOT NULL,
  title_en text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_customer_available boolean NOT NULL DEFAULT true,
  is_professional_available boolean NOT NULL DEFAULT true,
  is_enabled boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO astrology_systems (code,title_hi,title_en,description,is_enabled,sort_order) VALUES
 ('bhrigu','भृगु सहित ज्योतिष','Bhrigu-based Astrology','भृगु परंपरा के स्रोत-सत्यापित नियमों के अनुसार; किसी एक आधुनिक व्याख्या को सार्वभौमिक नहीं माना जाएगा।',false,10),
 ('vedic','वैदिक ज्योतिष','Vedic Astrology','वैदिक ज्योतिषीय गणना और फलादेश।',false,20),
 ('lal_kitab','लाल किताब','Lal Kitab','लाल किताब की विशिष्ट पद्धति के अनुसार अलग विश्लेषण।',false,30),
 ('kp','केपी ज्योतिष','KP Astrology','नक्षत्र और सब-लॉर्ड आधारित पद्धति।',false,40),
 ('jaimini','जैमिनी ज्योतिष','Jaimini Astrology','जैमिनी सिद्धांतों के अनुसार विश्लेषण।',false,50),
 ('nadi','नाड़ी ज्योतिष','Nadi Astrology','स्रोत और परंपरा के अनुसार नाड़ी पद्धति।',false,60),
 ('tajik','ताजिक ज्योतिष','Tajika Astrology','ताजिक वार्षिक/प्रश्न परंपरा।',false,70),
 ('samudrik','सामुद्रिक शास्त्र','Samudrika Shastra','सामुद्रिक अध्ययन; जन्म-कुंडली गणना से अलग।',false,80),
 ('numerology','अंक ज्योतिष','Numerology','अंक-आधारित पारंपरिक अध्ययन।',false,90),
 ('prashna','प्रश्न ज्योतिष','Prashna Astrology','प्रश्न समय और स्थान आधारित विश्लेषण।',false,100)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS kundli_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  label text NOT NULL DEFAULT 'जन्म कुंडली',
  encrypted_birth_data text NOT NULL,
  birth_data_key_version text NOT NULL,
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kundli_records_customer_created_idx
  ON kundli_records(customer_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS kundli_calculation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kundli_record_id uuid NOT NULL REFERENCES kundli_records(id) ON DELETE RESTRICT,
  astrology_system_code text NOT NULL REFERENCES astrology_systems(code) ON DELETE RESTRICT,
  engine_name text NOT NULL,
  engine_version text NOT NULL,
  calculation_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_payload jsonb,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','completed','failed','review_required')),
  error_code text,
  calculated_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (kundli_record_id, astrology_system_code, engine_name, engine_version, calculation_settings)
);
CREATE INDEX IF NOT EXISTS kundli_runs_record_created_idx
  ON kundli_calculation_runs(kundli_record_id, created_at DESC);

CREATE TABLE IF NOT EXISTS remedy_traditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),
  title_hi text NOT NULL,
  title_en text NOT NULL,
  description text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO remedy_traditions (code,title_hi,title_en,description,sort_order) VALUES
 ('vedic','वैदिक परंपरा','Vedic Tradition','वैदिक ग्रंथों और परंपरागत विधानों पर आधारित सामग्री।',10),
 ('puranic','पौराणिक परंपरा','Puranic Tradition','पुराण और संबंधित परंपराओं से संदर्भित सामग्री।',20),
 ('tantric','तांत्रिक परंपरा','Tantric Tradition','विशिष्ट परंपरा, दीक्षा और विशेषज्ञता की आवश्यकताओं सहित।',30),
 ('shabar','शाबर परंपरा','Shabar Tradition','शाबर मंत्र परंपरा; स्रोत और प्रामाणिकता समीक्षा आवश्यक।',40),
 ('agama_nigama','आगम एवं निगम','Agama and Nigama','आगमिक और निगम परंपराओं के अनुसार।',50),
 ('nath_siddha','नाथ एवं सिद्ध परंपरा','Nath and Siddha','संबंधित संप्रदाय और स्रोत के अनुसार।',60),
 ('bhakti_sant','भक्ति एवं संत परंपरा','Bhakti and Sant','भक्ति, संत साहित्य और साधना परंपरा।',70),
 ('folk_regional','लोक एवं क्षेत्रीय परंपरा','Folk and Regional','क्षेत्रीय/लोक परंपरा; क्षेत्र और समुदाय संदर्भ दर्ज करना अनिवार्य।',80),
 ('south_indian','दक्षिण भारतीय परंपराएँ','South Indian Traditions','क्षेत्रीय आगमिक और धार्मिक परंपराएँ।',90),
 ('jain_buddhist','जैन एवं बौद्ध परंपराएँ','Jain and Buddhist Traditions','अलग धार्मिक परंपराओं की सामग्री; हिन्दू उपायों के साथ मिश्रित नहीं।',100)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS remedies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tradition_id uuid NOT NULL REFERENCES remedy_traditions(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_hi text NOT NULL,
  title_en text NOT NULL,
  remedy_type text NOT NULL CHECK (remedy_type IN
    ('mantra','path_stotra','puja','havan_yagya','gemstone','yantra','daan_seva','vrat_upvas','tantra_sadhana','shabar_mantra','ritual','other')),
  summary text NOT NULL DEFAULT '',
  procedure_text text NOT NULL DEFAULT '',
  materials jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_text text,
  source_references jsonb NOT NULL DEFAULT '[]'::jsonb,
  astrology_system_codes text[] NOT NULL DEFAULT '{}',
  related_topics text[] NOT NULL DEFAULT '{}',
  risk_level text NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low','moderate','high','restricted')),
  expertise_required text NOT NULL DEFAULT 'none' CHECK (expertise_required IN ('none','qualified_practitioner','initiation_required','specialist_supervision')),
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','under_review','verified','rejected')),
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft','approved','published','archived')),
  is_paid boolean NOT NULL DEFAULT false,
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  published_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT remedies_published_requires_verified CHECK (
    publication_status <> 'published' OR (verification_status = 'verified' AND jsonb_array_length(source_references) > 0)
  )
);
CREATE INDEX IF NOT EXISTS remedies_tradition_status_idx
  ON remedies(tradition_id, publication_status, verification_status);
CREATE INDEX IF NOT EXISTS remedies_type_status_idx
  ON remedies(remedy_type, publication_status);

CREATE TABLE IF NOT EXISTS kundli_remedy_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kundli_calculation_run_id uuid NOT NULL REFERENCES kundli_calculation_runs(id) ON DELETE RESTRICT,
  remedy_id uuid NOT NULL REFERENCES remedies(id) ON DELETE RESTRICT,
  recommended_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  recommendation_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'suggested'
    CHECK (status IN ('suggested','accepted','declined','completed','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kundli_calculation_run_id, remedy_id)
);
