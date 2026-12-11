import { Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class CmsPublicService {
  constructor(private readonly database: DatabaseService) {}

  async getPublishedPage(slug: string, locale: string) {
    const safeLocale = locale === "en" ? "en" : "hi";
    const result = await this.database.query(
      `SELECT p.slug,p.status,
        COALESCE(primary_t.title,fallback.t_fallback) AS title,
        COALESCE(primary_t.description,fallback.d_fallback) AS description,
        COALESCE(primary_t.seo_title,fallback.seo_title_fallback) AS seo_title,
        COALESCE(primary_t.seo_description,fallback.seo_description_fallback) AS seo_description,
        COALESCE(sections.items,'[]'::json) AS sections
       FROM cms_pages p
       LEFT JOIN cms_page_translations primary_t ON primary_t.page_id=p.id AND primary_t.locale=$2
       LEFT JOIN LATERAL (
         SELECT t.title AS t_fallback,t.description AS d_fallback,t.seo_title AS seo_title_fallback,
                t.seo_description AS seo_description_fallback
         FROM cms_page_translations t WHERE t.page_id=p.id
         ORDER BY CASE t.locale WHEN 'hi' THEN 0 ELSE 1 END LIMIT 1
       ) fallback ON true
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object(
           'id',s.id,'key',s.section_key,'type',s.section_type,'content',s.content,'sortOrder',s.sort_order
         ) ORDER BY s.sort_order,s.section_key) AS items
         FROM cms_sections s WHERE s.page_id=p.id AND s.is_visible=true
       ) sections ON true
       WHERE p.slug=$1 AND p.status='published'`,
      [slug, safeLocale],
    );
    return result.rows[0] ?? null;
  }

  async getPublicMenu(menuKey: string, locale: string) {
    const safeLocale = locale === "en" ? "en" : "hi";
    const result = await this.database.query(
      `SELECT m.menu_key,
        COALESCE(json_agg(json_build_object(
          'id',i.id,'parentId',i.parent_id,'label',i.label,'href',i.href,'sortOrder',i.sort_order
        ) ORDER BY i.sort_order,i.label) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items
       FROM navigation_menus m
       LEFT JOIN navigation_items i ON i.menu_id=m.id AND i.is_visible=true AND i.locale=$2
       WHERE m.menu_key=$1 AND m.is_visible=true
       GROUP BY m.id,m.menu_key`,
      [menuKey, safeLocale],
    );
    return result.rows[0] ?? { menu_key: menuKey, items: [] };
  }
}
