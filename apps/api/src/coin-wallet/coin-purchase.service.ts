import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";

type PurchaseOrder = {
  id: string;
  order_number: string;
  customer_id: string;
  coin_package_id: string;
  coin_amount: string;
  amount_paise: string;
  currency: string;
  status: string;
  created_at: Date | string;
};

@Injectable()
export class CoinPurchaseService {
  constructor(private readonly database: DatabaseService) {}

  private validateRequest(packageId: string, idempotencyKey: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(packageId)) {
      throw new BadRequestException("A valid coin package ID is required.");
    }
    if (!idempotencyKey || idempotencyKey.length > 200 || !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)) {
      throw new BadRequestException("A valid Idempotency-Key header is required.");
    }
  }

  private toResponse(order: PurchaseOrder) {
    return {
      id: order.id,
      orderNumber: order.order_number,
      packageId: order.coin_package_id,
      coinAmount: Number(order.coin_amount),
      amountPaise: Number(order.amount_paise),
      amountRupees: Number(order.amount_paise) / 100,
      currency: order.currency,
      status: order.status,
      createdAt: order.created_at,
    };
  }

  async getOrderStatus(customerId: string, orderId: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
      throw new BadRequestException("A valid wallet purchase order ID is required.");
    }
    const result = await this.database.query<{
      id: string;
      order_number: string;
      coin_amount: string;
      amount_paise: string;
      currency: string;
      status: string;
      created_at: Date | string;
      paid_at: Date | string | null;
      payment_id: string | null;
      payment_status: string | null;
      provider: string | null;
      attempt_status: string | null;
      provider_order_id: string | null;
      updated_at: Date | string | null;
      coins_credited: boolean;
    }>(
      `SELECT o.id,o.order_number,o.coin_amount,o.amount_paise,o.currency,o.status,o.created_at,o.paid_at,
              p.id AS payment_id,p.status AS payment_status,
              pa.provider,pa.status AS attempt_status,p.updated_at,
              EXISTS (
                SELECT 1 FROM coin_transactions ct
                WHERE ct.coin_purchase_order_id=o.id AND ct.reason='purchase'
              ) AS coins_credited
       FROM coin_purchase_orders o
       LEFT JOIN payments p ON p.coin_purchase_order_id=o.id
       LEFT JOIN LATERAL (
         SELECT provider,status,provider_order_id
         FROM payment_attempts WHERE payment_id=p.id
         ORDER BY created_at DESC LIMIT 1
       ) pa ON true
       WHERE o.id=$1 AND o.customer_id=$2`,
      [orderId, customerId],
    );
    const order = result.rows[0];
    if (!order) throw new NotFoundException("Wallet purchase order not found.");
    return {
      id: order.id,
      orderNumber: order.order_number,
      coinAmount: Number(order.coin_amount),
      amountPaise: Number(order.amount_paise),
      amountRupees: Number(order.amount_paise) / 100,
      currency: order.currency,
      status: order.status,
      payment: order.payment_id ? {
        id: order.payment_id,
        status: order.payment_status,
        provider: order.provider,
        attemptStatus: order.attempt_status,
      } : null,
      paidAt: order.paid_at,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      coinsCredited: order.coins_credited,
      actionRequired: order.payment_status === "needs_reconciliation" ||
        order.attempt_status === "needs_reconciliation" || order.attempt_status === "unknown",
    };
  }

  async createOrder(customerId: string, packageId: string, idempotencyKey: string) {
    this.validateRequest(packageId, idempotencyKey);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query<PurchaseOrder>(
        "SELECT id,order_number,customer_id,coin_package_id,coin_amount,amount_paise,currency,status,created_at FROM coin_purchase_orders WHERE idempotency_key=$1 FOR UPDATE",
        [idempotencyKey],
      );
      if (existing.rows[0]) {
        const order = existing.rows[0];
        if (order.customer_id !== customerId || order.coin_package_id !== packageId) {
          throw new ConflictException("Idempotency key was already used for a different wallet purchase.");
        }
        await client.query("COMMIT");
        return { ...this.toResponse(order), duplicate: true };
      }

      const packageResult = await client.query<{
        id: string; coin_amount: string; price_paise: string; currency: string;
      }>(
        "SELECT id,coin_amount,price_paise,currency FROM coin_packages WHERE id=$1 AND is_active=true FOR SHARE",
        [packageId],
      );
      const coinPackage = packageResult.rows[0];
      if (!coinPackage) throw new NotFoundException("This coin package is unavailable.");

      const orderNumber = `KPFJ-CN-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
      const inserted = await client.query<PurchaseOrder>(
        `INSERT INTO coin_purchase_orders
          (order_number,customer_id,coin_package_id,coin_amount,amount_paise,currency,status,idempotency_key)
         VALUES($1,$2,$3,$4,$5,$6,'pending',$7)
         ON CONFLICT (idempotency_key) DO NOTHING
         RETURNING id,order_number,customer_id,coin_package_id,coin_amount,amount_paise,currency,status,created_at`,
        [orderNumber,customerId,coinPackage.id,coinPackage.coin_amount,coinPackage.price_paise,coinPackage.currency,idempotencyKey],
      );

      let order = inserted.rows[0];
      let duplicate = false;
      if (!order) {
        const raced = await client.query<PurchaseOrder>(
          "SELECT id,order_number,customer_id,coin_package_id,coin_amount,amount_paise,currency,status,created_at FROM coin_purchase_orders WHERE idempotency_key=$1 FOR UPDATE",
          [idempotencyKey],
        );
        order = raced.rows[0];
        if (!order || order.customer_id !== customerId || order.coin_package_id !== packageId) {
          throw new ConflictException("Idempotency key was concurrently used for a different wallet purchase.");
        }
        duplicate = true;
      }
      await client.query("COMMIT");
      return { ...this.toResponse(order), duplicate };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listOrders(customerId: string) {
    const result = await this.database.query<PurchaseOrder>(
      `SELECT id,order_number,customer_id,coin_package_id,coin_amount,amount_paise,currency,status,created_at
       FROM coin_purchase_orders WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [customerId],
    );
    return result.rows.map((order) => this.toResponse(order));
  }
}
