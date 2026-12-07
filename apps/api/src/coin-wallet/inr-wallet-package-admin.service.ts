import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

type PackageInput = {
  code?: unknown;
  displayName?: unknown;
  description?: unknown;
  amountPaise?: unknown;
  isActive?: unknown;
};

type PackageRow = {
  id: string;
  code: string;
  display_name: string;
  description: string | null;
  amount_paise: string | number;
  currency: string;
  is_active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

@Injectable()
export class InrWalletPackageAdminService {
  constructor(private readonly database: DatabaseService) {}

  private parse(input: PackageInput, partial = false) {
    const values: Record<string, unknown> = {};
    if (!partial || input.code !== undefined) {
      const code = typeof input.code === "string" ? input.code.trim().toLowerCase() : "";
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(code) || code.length > 60) {
        throw new BadRequestException("Package code must use lowercase letters, numbers and hyphens.");
      }
      values.code = code;
    }
    if (!partial || input.displayName !== undefined) {
      const name = typeof input.displayName === "string" ? input.displayName.trim() : "";
      if (!name || name.length > 100) throw new BadRequestException("Package name is required and limited to 100 characters.");
      values.display_name = name;
    }
    if (!partial || input.description !== undefined) {
      const description = input.description === undefined || input.description === null || input.description === ""
        ? null : typeof input.description === "string" ? input.description.trim() : undefined;
      if (description === undefined || (description !== null && description.length > 500)) {
        throw new BadRequestException("Description must be text up to 500 characters.");
      }
      values.description = description;
    }
    if (!partial || input.amountPaise !== undefined) {
      const amount = input.amountPaise;
      if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
        throw new BadRequestException("Recharge amount must be a positive integer number of paise.");
      }
      values.amount_paise = amount;
    }
    if (input.isActive !== undefined) {
      if (typeof input.isActive !== "boolean") throw new BadRequestException("isActive must be a boolean.");
      values.is_active = input.isActive;
    } else if (!partial) {
      values.is_active = false;
    }
    return values;
  }

  private response(row: PackageRow) {
    const paise = Number(row.amount_paise);
    return {
      id: row.id,
      code: row.code,
      displayName: row.display_name,
      description: row.description,
      amountPaise: paise,
      amountRupees: paise / 100,
      currency: row.currency,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listPackages() {
    const result = await this.database.query<PackageRow>(
      `SELECT id,code,display_name,description,amount_paise,currency,is_active,created_at,updated_at
       FROM wallet_topup_packages ORDER BY created_at DESC,display_name ASC`,
    );
    return result.rows.map((row) => this.response(row));
  }

  async createPackage(actorId: string, input: PackageInput) {
    const values = this.parse(input);
    try {
      const result = await this.database.query<PackageRow>(
        `INSERT INTO wallet_topup_packages(code,display_name,description,amount_paise,is_active,created_by,updated_by)
         VALUES($1,$2,$3,$4,$5,$6,$6)
         RETURNING id,code,display_name,description,amount_paise,currency,is_active,created_at,updated_at`,
        [values.code,values.display_name,values.description,values.amount_paise,values.is_active,actorId],
      );
      await this.database.query(
        `INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         VALUES($1,'inr_wallet_package.created','wallet_topup_package',$2,$3::jsonb)`,
        [actorId,result.rows[0].id,JSON.stringify({
          code:values.code,amountPaise:values.amount_paise,isActive:values.is_active,
        })],
      );
      return this.response(result.rows[0]);
    } catch (error) {
      if ((error as {code?:string}).code === "23505") throw new ConflictException("A recharge package with this code already exists.");
      throw error;
    }
  }

  async updatePackage(actorId: string, id: string, input: PackageInput) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException("Invalid package ID.");
    const values = this.parse(input,true);
    const columns = Object.keys(values);
    if (!columns.length) throw new BadRequestException("Provide at least one package field to update.");
    const assignments = columns.map((column,index)=>`${column}=$${index+1}`).join(",");
    const params = columns.map((column)=>values[column]);
    params.push(actorId,id);
    try {
      const result = await this.database.query<PackageRow>(
        `UPDATE wallet_topup_packages SET ${assignments},updated_by=$${params.length-1},updated_at=now()
         WHERE id=$${params.length}
         RETURNING id,code,display_name,description,amount_paise,currency,is_active,created_at,updated_at`,
        params,
      );
      if (!result.rows[0]) throw new NotFoundException("INR Wallet recharge package not found.");
      await this.database.query(
        `INSERT INTO audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
         VALUES($1,'inr_wallet_package.updated','wallet_topup_package',$2,$3::jsonb)`,
        [actorId,id,JSON.stringify(values)],
      );
      return this.response(result.rows[0]);
    } catch (error) {
      if ((error as {code?:string}).code === "23505") throw new ConflictException("A recharge package with this code already exists.");
      throw error;
    }
  }
}
