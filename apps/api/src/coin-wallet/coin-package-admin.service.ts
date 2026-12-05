import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { QueryResultRow } from "pg";

type PackageInput = { code?: unknown; displayName?: unknown; description?: unknown; coinAmount?: unknown; pricePaise?: unknown; isActive?: unknown };
type PackageRow = QueryResultRow & { id: string; code: string; display_name: string; description: string | null; coin_amount: string | number; price_paise: string | number; currency: string; is_active: boolean; created_at: Date | string; updated_at: Date | string };
@Injectable()
export class CoinPackageAdminService {
  constructor(private readonly database: DatabaseService) {}

  private parse(input: PackageInput, partial = false) {
    const parsed: Record<string, unknown> = {};
    if (!partial || input.code !== undefined) {
      const code = typeof input.code === "string" ? input.code.trim().toLowerCase() : "";
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || code.length > 60) throw new BadRequestException("Package code must use lowercase letters, numbers and hyphens.");
      parsed.code = code;
    }
    if (!partial || input.displayName !== undefined) {
      const name = typeof input.displayName === "string" ? input.displayName.trim() : "";
      if (!name || name.length > 100) throw new BadRequestException("Package name is required and limited to 100 characters.");
      parsed.display_name = name;
    }
    if (!partial || input.description !== undefined) {
      const description = input.description === undefined || input.description === null || input.description === "" ? null : typeof input.description === "string" ? input.description.trim() : undefined;
      if (description === undefined || (description !== null && description.length > 500)) throw new BadRequestException("Description must be text up to 500 characters.");
      parsed.description = description;
    }
    if (!partial || input.coinAmount !== undefined) {
      const coins = input.coinAmount;
      if (typeof coins !== "number" || !Number.isSafeInteger(coins) || coins <= 0) throw new BadRequestException("Coin amount must be a positive whole number.");
      parsed.coin_amount = coins;
    }
    if (!partial || input.pricePaise !== undefined) {
      const price = input.pricePaise;
      if (typeof price !== "number" || !Number.isSafeInteger(price) || price <= 0) throw new BadRequestException("Price must be a positive INR amount in paise.");
      parsed.price_paise = price;
    }
    if (input.isActive !== undefined) {
      if (typeof input.isActive !== "boolean") throw new BadRequestException("isActive must be a boolean.");
      parsed.is_active = input.isActive;
    } else if (!partial) parsed.is_active = false;
    return parsed;
  }

  private response(row: PackageRow) {
    return { id: row.id, code: row.code, displayName: row.display_name, description: row.description,
      coinAmount: Number(row.coin_amount), pricePaise: Number(row.price_paise),
      priceRupees: Number(row.price_paise) / 100, currency: row.currency,
      isActive: row.is_active, createdAt: row.created_at, updatedAt: row.updated_at };
  }

  async listPackages() {
    const result = await this.database.query<PackageRow>(
      `SELECT id,code,display_name,description,coin_amount,price_paise,currency,is_active,created_at,updated_at
       FROM coin_packages ORDER BY created_at DESC,display_name ASC`);
    return result.rows.map((row) => this.response(row));
  }

  async createPackage(actorId: string, input: PackageInput) {
    const values = this.parse(input);
    try {
      const result = await this.database.query<PackageRow>(
        `INSERT INTO coin_packages(code,display_name,description,coin_amount,price_paise,is_active,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$7)
         RETURNING id,code,display_name,description,coin_amount,price_paise,currency,is_active,created_at,updated_at`,
        [values.code,values.display_name,values.description,values.coin_amount,values.price_paise,values.is_active,actorId]);
      await this.database.query(
        `INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         VALUES($1,'coin_package.created','coin_package',$2,$3)`,
        [actorId,result.rows[0].id,JSON.stringify({code:values.code,coinAmount:values.coin_amount,pricePaise:values.price_paise,isActive:values.is_active})]);
      return this.response(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new ConflictException("A package with this code already exists.");
      throw error;
    }
  }

  async updatePackage(actorId: string, id: string, input: PackageInput) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException("Invalid package ID.");
    const values = this.parse(input, true);
    if (!Object.keys(values).length) throw new BadRequestException("Provide at least one package field to update.");
    const columns = Object.keys(values);
    const assignments = columns.map((column, index) => `${column}=$${index + 1}`).join(",");
    const params = columns.map((column) => values[column]);
    params.push(actorId,id);
    try {
      const result = await this.database.query<PackageRow>(
        `UPDATE coin_packages SET ${assignments},updated_by=$${params.length-1},updated_at=now()
         WHERE id=$${params.length} 
         RETURNING id,code,display_name,description,coin_amount,price_paise,currency,is_active,created_at,updated_at`,
        params);
      if (!result.rows[0]) throw new NotFoundException("Coin package not found.");
      await this.database.query(
        `INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         VALUES($1,'coin_package.updated','coin_package',$2,$3)`,
        [actorId,id,JSON.stringify(values)]);
      return this.response(result.rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new ConflictException("A package with this code already exists.");
      throw error;
    }
  }
}
