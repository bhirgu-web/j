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
}
