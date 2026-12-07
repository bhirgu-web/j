import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class WebsiteAdminService {
  constructor(private readonly database: DatabaseService) {}

  async getActiveTheme() {
    const result = await this.database.query<{ theme_code:string }>("SELECT theme_code FROM site_theme_activation WHERE singleton=true");
    return { themeCode: result.rows[0]?.theme_code ?? "hybrid" };
  }

  async getPublicFeatures() {
    const result = await this.database.query("SELECT feature_key,name,description,is_enabled,is_visible,sort_order FROM site_features WHERE is_enabled=true AND is_visible=true ORDER BY sort_order,name");
    return result.rows;
  }

  async getThemes() {
    const result = await this.database.query(
      `SELECT t.code, t.name, t.description, t.is_available,
              (a.theme_code = t.code) AS is_active
       FROM site_themes t
       LEFT JOIN site_theme_activation a ON a.singleton = true
       ORDER BY CASE t.code WHEN 'hybrid' THEN 1 WHEN 'traditional' THEN 2 ELSE 3 END`);
    return result.rows;
  }

  async activateTheme(actorId: string, themeInput: unknown) {
    if (typeof themeInput !== "string" || !/^[a-z][a-z0-9_-]{1,40}$/.test(themeInput)) throw new BadRequestException("Invalid theme code.");
    const theme = await this.database.query<{ code: string }>(
      "SELECT code FROM site_themes WHERE code=$1 AND is_available=true", [themeInput]);
    if (!theme.rowCount) throw new NotFoundException("Theme is not available.");
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO site_theme_activation (singleton,theme_code,updated_by,updated_at)
         VALUES (true,$1,$2,now())
         ON CONFLICT (singleton) DO UPDATE SET theme_code=EXCLUDED.theme_code,updated_by=EXCLUDED.updated_by,updated_at=now()`,
        [themeInput, actorId]);
      await client.query(
        "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'website.theme_activated','site_theme',$2,$3)",
        [actorId,themeInput,JSON.stringify({themeCode:themeInput})]);
      await client.query("COMMIT");
    } catch(error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
    return { success:true, activeTheme:themeInput };
  }

  async getFeatures() {
    const result = await this.database.query(
      `SELECT feature_key, name, description, is_enabled, is_visible, sort_order, settings, updated_at
       FROM site_features ORDER BY sort_order, name`);
    return result.rows;
  }

  async updateFeature(actorId: string, key: string, input: { isEnabled?: unknown; isVisible?: unknown }) {
    if (!/^[a-z][a-z0-9_-]{1,60}$/.test(key)) throw new BadRequestException("Invalid feature key.");
    const enabled = typeof input.isEnabled === "boolean" ? input.isEnabled : null;
    const visible = typeof input.isVisible === "boolean" ? input.isVisible : null;
    if (enabled === null && visible === null) throw new BadRequestException("Provide isEnabled and/or isVisible as a boolean.");
    const current = await this.database.query<{ feature_key:string; is_enabled:boolean; is_visible:boolean }>(
      "SELECT feature_key,is_enabled,is_visible FROM site_features WHERE feature_key=$1", [key]);
    if (!current.rowCount) throw new NotFoundException("Feature not found.");
    const updated = await this.database.query(
      `UPDATE site_features
       SET is_enabled=COALESCE($1,is_enabled), is_visible=COALESCE($2,is_visible), updated_by=$3, updated_at=now()
       WHERE feature_key=$4
       RETURNING feature_key,name,description,is_enabled,is_visible,sort_order,settings,updated_at`,
      [enabled,visible,actorId,key]);
    await this.database.query(
      "INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'website.feature_updated','site_feature',$2,$3)",
      [actorId,key,JSON.stringify({isEnabled:enabled,isVisible:visible})]);
    return updated.rows[0];
  }

  async listPages() {
    const result = await this.database.query(
      `SELECT p.id,p.slug,p.status,p.created_at,p.updated_at,
              COALESCE(json_agg(json_build_object('locale',t.locale,'title',t.title,'description',t.description) ORDER BY t.locale)
                FILTER (WHERE t.id IS NOT NULL),'[]'::json) AS translations
       FROM cms_pages p LEFT JOIN cms_page_translations t ON t.page_id=p.id
       GROUP BY p.id ORDER BY p.updated_at DESC`);
    return result.rows;
  }

  async getPage(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException("Invalid page id.");
    const page = await this.database.query(
      "SELECT id,slug,status,created_at,updated_at FROM cms_pages WHERE id=$1", [id]);
    if (!page.rowCount) throw new NotFoundException("Page not found.");
    const [translations,sections] = await Promise.all([
      this.database.query("SELECT locale,title,description,seo_title,seo_description FROM cms_page_translations WHERE page_id=$1 ORDER BY locale",[id]),
      this.database.query("SELECT id,section_key,section_type,content,is_visible,sort_order,updated_at FROM cms_sections WHERE page_id=$1 ORDER BY sort_order",[id]),
    ]);
    return { ...page.rows[0], translations:translations.rows, sections:sections.rows };
  }

  async createPage(actorId: string, input: { slug?:unknown; status?:unknown; titleHi?:unknown; descriptionHi?:unknown; titleEn?:unknown; descriptionEn?:unknown }) {
    const slug=typeof input.slug==="string"?input.slug.trim().toLowerCase():"";
    if(input.status!==undefined&&input.status!=="draft"&&input.status!=="published")throw new BadRequestException("Status must be draft or published.");
    const status=input.status==="published"?"published":"draft";
    const titleHi=typeof input.titleHi==="string"?input.titleHi.trim():"";
    const titleEn=typeof input.titleEn==="string"?input.titleEn.trim():"";
    const descriptionHi=typeof input.descriptionHi==="string"?input.descriptionHi.trim():"";
    const descriptionEn=typeof input.descriptionEn==="string"?input.descriptionEn.trim():"";
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>80)throw new BadRequestException("Page slug must use lowercase letters, numbers and hyphens.");
    if(!titleHi&&!titleEn)throw new BadRequestException("At least one Hindi or English page title is required.");
    if(titleHi.length>180||titleEn.length>180||descriptionHi.length>5000||descriptionEn.length>5000)throw new BadRequestException("Page titles are limited to 180 characters and descriptions to 5000 characters.");
    if(status==="published"&&!titleHi)throw new BadRequestException("Hindi title is required before publishing.");
    const client=await this.database.getPool().connect();
    try{
      await client.query("BEGIN");
      const created=await client.query("INSERT INTO cms_pages (slug,status) VALUES ($1,$2) RETURNING id,slug,status,created_at,updated_at",[slug,status]);
      const id=created.rows[0].id;
      if(titleHi)await client.query("INSERT INTO cms_page_translations (page_id,locale,title,description) VALUES ($1,'hi',$2,$3)",[id,titleHi,descriptionHi||null]);
      if(titleEn)await client.query("INSERT INTO cms_page_translations (page_id,locale,title,description) VALUES ($1,'en',$2,$3)",[id,titleEn,descriptionEn||null]);
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'cms.page_created','cms_page',$2,$3)",[actorId,id,JSON.stringify({slug,status})]);
      await client.query("COMMIT");
      return created.rows[0];
    }catch(error){await client.query("ROLLBACK");throw error;}
    finally{client.release();}
  }

  async updatePage(actorId: string, id: string, input: { status?:unknown; titleHi?:unknown; descriptionHi?:unknown; titleEn?:unknown; descriptionEn?:unknown; seoTitleHi?:unknown; seoDescriptionHi?:unknown; seoTitleEn?:unknown; seoDescriptionEn?:unknown }) {
    if(!/^[0-9a-f-]{36}$/i.test(id))throw new BadRequestException("Invalid page id.");
    const status=input.status==="published"?"published":input.status==="draft"?"draft":input.status==="archived"?"archived":null;
    const titleHi=typeof input.titleHi==="string"?input.titleHi.trim():null;
    const titleEn=typeof input.titleEn==="string"?input.titleEn.trim():null;
    const descriptionHi=typeof input.descriptionHi==="string"?input.descriptionHi.trim():null;
    const descriptionEn=typeof input.descriptionEn==="string"?input.descriptionEn.trim():null;
    const seoTitleHi=typeof input.seoTitleHi==="string"?input.seoTitleHi.trim():null;
    const seoDescriptionHi=typeof input.seoDescriptionHi==="string"?input.seoDescriptionHi.trim():null;
    const seoTitleEn=typeof input.seoTitleEn==="string"?input.seoTitleEn.trim():null;
    const seoDescriptionEn=typeof input.seoDescriptionEn==="string"?input.seoDescriptionEn.trim():null;
    if(input.status!==undefined&&!["draft","published","archived"].includes(String(input.status)))throw new BadRequestException("Invalid page status.");
    if((titleHi!==null&&(titleHi.length<1||titleHi.length>180))||(titleEn!==null&&(titleEn.length<1||titleEn.length>180))||(descriptionHi!==null&&descriptionHi.length>5000)||(descriptionEn!==null&&descriptionEn.length>5000)||(seoTitleHi!==null&&seoTitleHi.length>180)||(seoTitleEn!==null&&seoTitleEn.length>180)||(seoDescriptionHi!==null&&seoDescriptionHi.length>320)||(seoDescriptionEn!==null&&seoDescriptionEn.length>320))throw new BadRequestException("Page titles are limited to 180 characters, descriptions to 5000, SEO titles to 180 and SEO descriptions to 320 characters.");
    const client=await this.database.getPool().connect();
    try{
      await client.query("BEGIN");
      const current=await client.query("SELECT id,status FROM cms_pages WHERE id=$1 FOR UPDATE",[id]);
      if(!current.rowCount)throw new NotFoundException("Page not found.");
      const nextStatus=status??current.rows[0].status;
      const currentHi=await client.query("SELECT title FROM cms_page_translations WHERE page_id=$1 AND locale='hi'",[id]);
      const nextHi=titleHi!==null?titleHi:currentHi.rows[0]?.title??"";
      if(nextStatus==="published"&&!nextHi)throw new BadRequestException("Hindi title is required before publishing.");
      if(status)await client.query("UPDATE cms_pages SET status=$1,updated_at=now() WHERE id=$2",[status,id]);
      if(titleHi!==null)await client.query(
        `INSERT INTO cms_page_translations (page_id,locale,title,description) VALUES ($1,'hi',$2,$3)
         ON CONFLICT (page_id,locale) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description`,
        [id,titleHi,descriptionHi]);
      else if(descriptionHi!==null)await client.query("UPDATE cms_page_translations SET description=$1 WHERE page_id=$2 AND locale='hi'",[descriptionHi,id]);
      if(titleEn!==null)await client.query(
        `INSERT INTO cms_page_translations (page_id,locale,title,description) VALUES ($1,'en',$2,$3)
         ON CONFLICT (page_id,locale) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description`,
        [id,titleEn,descriptionEn]);
      else if(descriptionEn!==null)await client.query("UPDATE cms_page_translations SET description=$1 WHERE page_id=$2 AND locale='en'",[descriptionEn,id]);
      if(seoTitleHi!==null||seoDescriptionHi!==null)await client.query("UPDATE cms_page_translations SET seo_title=COALESCE($1,seo_title),seo_description=COALESCE($2,seo_description) WHERE page_id=$3 AND locale='hi'",[seoTitleHi,seoDescriptionHi,id]);
      if(seoTitleEn!==null||seoDescriptionEn!==null)await client.query("UPDATE cms_page_translations SET seo_title=COALESCE($1,seo_title),seo_description=COALESCE($2,seo_description) WHERE page_id=$3 AND locale='en'",[seoTitleEn,seoDescriptionEn,id]);
      await client.query("UPDATE cms_pages SET updated_at=now() WHERE id=$1",[id]);
      await client.query("INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,metadata) VALUES ($1,'cms.page_updated','cms_page',$2,$3)",[actorId,id,JSON.stringify({status,titleHiChanged:titleHi!==null,titleEnChanged:titleEn!==null})]);
      await client.query("COMMIT");
      return {success:true};
    }catch(error){await client.query("ROLLBACK");throw error;}
    finally{client.release();}
  }

  async saveSections(actorId: string, pageId: string, input: unknown) {
    if (!/^[0-9a-f-]{36}$/i.test(pageId)) throw new BadRequestException("Invalid page id.");
    if (!Array.isArray(input) || input.length > 30) throw new BadRequestException("Provide up to 30 page sections.");
    const allowedTypes = new Set(["hero", "text", "service_grid", "image", "faq", "cta", "banner"]);
    const sections = input.map((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new BadRequestException("Invalid section.");
      const item = raw as Record<string, unknown>;
      const key = typeof item.key === "string" ? item.key.trim() : "";
      const type = typeof item.type === "string" ? item.type : "";
      const content = item.content;
      const sortOrder = item.sortOrder === undefined ? 0 : item.sortOrder;
      if (!/^[a-z][a-z0-9_-]{1,50}$/.test(key) || !allowedTypes.has(type)) throw new BadRequestException("Section key or type is invalid.");
      if (!content || typeof content !== "object" || Array.isArray(content) || JSON.stringify(content).length > 20000) throw new BadRequestException("Section content must be a JSON object under 20 KB.");
      if (!Number.isInteger(sortOrder) || Number(sortOrder) < 0 || Number(sortOrder) > 1000) throw new BadRequestException("Section sort order must be between 0 and 1000.");
      return { key, type, content, sortOrder: Number(sortOrder), isVisible: item.isVisible !== false };
    });
    if (new Set(sections.map((item) => item.key)).size !== sections.length) throw new BadRequestException("Section keys must be unique within a page.");
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const page = await client.query("SELECT id FROM cms_pages WHERE id=$1 FOR UPDATE", [pageId]);
      if (!page.rowCount) throw new NotFoundException("Page not found.");
      for (const section of sections) {
        await client.query(
          `INSERT INTO cms_sections(page_id,section_key,section_type,content,is_visible,sort_order,updated_by,updated_at)
           VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,now())
           ON CONFLICT(page_id,section_key) DO UPDATE SET section_type=EXCLUDED.section_type,
             content=EXCLUDED.content,is_visible=EXCLUDED.is_visible,sort_order=EXCLUDED.sort_order,
             updated_by=EXCLUDED.updated_by,updated_at=now()`,
          [pageId, section.key, section.type, JSON.stringify(section.content), section.isVisible, section.sortOrder, actorId],
        );
      }
      await client.query("UPDATE cms_pages SET updated_at=now() WHERE id=$1", [pageId]);
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'cms.sections_saved','cms_page',$2,$3)",
        [actorId, pageId, JSON.stringify({ sectionCount: sections.length, keys: sections.map((item) => item.key) })],
      );
      await client.query("COMMIT");
      return { success: true, savedCount: sections.length };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

}
