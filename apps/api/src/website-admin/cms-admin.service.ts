import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class CmsAdminService {
  constructor(private readonly database: DatabaseService) {}

  async listMenus() {
    const result = await this.database.query(
      `SELECT m.id,m.menu_key,m.name,m.is_visible,m.updated_at,
        COALESCE(json_agg(json_build_object(
          'id',i.id,'parentId',i.parent_id,'locale',i.locale,'label',i.label,'href',i.href,
          'isVisible',i.is_visible,'sortOrder',i.sort_order
        ) ORDER BY i.locale,i.sort_order,i.label) FILTER (WHERE i.id IS NOT NULL),'[]'::json) AS items
       FROM navigation_menus m LEFT JOIN navigation_items i ON i.menu_id=m.id
       GROUP BY m.id ORDER BY m.menu_key`,
    );
    return result.rows;
  }

  async saveMenu(actorId: string, menuKey: string, input: unknown) {
    if (!/^[a-z][a-z0-9_-]{1,40}$/.test(menuKey)) throw new BadRequestException("Invalid menu key.");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new BadRequestException("Invalid menu payload.");
    const body = input as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const isVisible = typeof body.isVisible === "boolean" ? body.isVisible : true;
    if (!name || name.length > 100) throw new BadRequestException("Menu name is required and limited to 100 characters.");
    if (!Array.isArray(body.items) || body.items.length > 100) throw new BadRequestException("Provide up to 100 menu items.");
    const items = body.items.map((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new BadRequestException("Invalid menu item.");
      const item = raw as Record<string, unknown>;
      const label = typeof item.label === "string" ? item.label.trim() : "";
      const href = typeof item.href === "string" ? item.href.trim() : "";
      const locale = item.locale === "en" ? "en" : item.locale === "hi" ? "hi" : "";
      const sortOrder = item.sortOrder === undefined ? 0 : item.sortOrder;
      const parentId = item.parentId === null || item.parentId === undefined || item.parentId === "" ? null : String(item.parentId);
      const id = item.id === undefined || item.id === null || item.id === "" ? null : String(item.id);
      if (!label || label.length > 80 || !locale || !href.startsWith("/") || href.startsWith("//") || href.includes("\\") || /[\r\n]/.test(href)) throw new BadRequestException("Menu item label, locale or internal URL is invalid.");
      if (!Number.isInteger(sortOrder) || Number(sortOrder) < 0 || Number(sortOrder) > 1000) throw new BadRequestException("Menu sort order must be between 0 and 1000.");
      if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException("Invalid menu item id.");
      if (parentId && !/^[0-9a-f-]{36}$/i.test(parentId)) throw new BadRequestException("Invalid parent menu item id.");
      return { id, parentId, label, href, locale, sortOrder: Number(sortOrder), isVisible: item.isVisible !== false };
    });
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const menu = await client.query(
        `INSERT INTO navigation_menus(menu_key,name,is_visible,updated_at) VALUES($1,$2,$3,now())
         ON CONFLICT(menu_key) DO UPDATE SET name=EXCLUDED.name,is_visible=EXCLUDED.is_visible,updated_at=now()
         RETURNING id`,
        [menuKey, name, isVisible],
      );
      const menuId = menu.rows[0].id;
      const existing = await client.query<{ id: string }>("SELECT id FROM navigation_items WHERE menu_id=$1", [menuId]);
      const existingIds = new Set(existing.rows.map((row) => row.id));
      const retained = new Set<string>();\n      for (const item of items) {
        if (item.parentId && !existingIds.has(item.parentId)) throw new BadRequestException("A submenu parent must already exist in this menu. Save its parent first.");
        if (item.id) {
          if (!existingIds.has(item.id)) throw new BadRequestException("Menu item does not belong to this menu.");
          await client.query(
            "UPDATE navigation_items SET parent_id=$1,label=$2,href=$3,locale=$4,is_visible=$5,sort_order=$6 WHERE id=$7 AND menu_id=$8",
            [item.parentId,item.label,item.href,item.locale,item.isVisible,item.sortOrder,item.id,menuId],
          );
        } else {
          const inserted = await client.query<{ id: string }>(
            "INSERT INTO navigation_items(menu_id,parent_id,label,href,locale,is_visible,sort_order) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
            [menuId,item.parentId,item.label,item.href,item.locale,item.isVisible,item.sortOrder],
          );
          existingIds.add(inserted.rows[0].id);\n          retained.add(inserted.rows[0].id);
        }
      }
      const retained = items.filter((item) => item.id).map((item) => item.id);
      await client.query(
        "UPDATE navigation_items SET is_visible=false WHERE menu_id=$1 AND NOT (id = ANY($2::uuid[]))",
        [menuId,retained],
      );
      await client.query(
        "INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata) VALUES($1,'cms.navigation_saved','navigation_menu',$2,$3)",
        [actorId,menuId,JSON.stringify({menuKey,itemCount:items.length})],
      );
      await client.query("COMMIT");
      return { success:true, menuId, savedCount:items.length };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }
}
