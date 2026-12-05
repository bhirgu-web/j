import { Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class CoinPaymentStatusService {
  constructor(private readonly database: DatabaseService) {}

  async getOrderStatus(customerId: string, purchaseOrderId: string) {
    const result = await this.database.query<{
      id: string;
      order_number: string;
      coin_amount: string;
      amount_paise: string;
      currency: string;
      order_status: string;
      paid_at: Date | null;
      created_at: Date;
      payment_status: string | null;
      attempt_status: string | null;
      coins_credited: boolean;
    }>(
      `SELECT o.id,o.order_number,o.coin_amount,o.amount_paise,o.currency,
              o.status AS order_status,o.paid_at,o.created_at,
              p.status AS payment_status,pa.status AS attempt_status,
              EXISTS (
                SELECT 1 FROM coin_transactions ct
                WHERE ct.coin_purchase_order_id=o.id AND ct.reason='purchase'
              ) AS coins_credited
       FROM coin_purchase_orders o
       LEFT JOIN payments p ON p.coin_purchase_order_id=o.id
       LEFT JOIN LATERAL (
         SELECT status FROM payment_attempts
         WHERE payment_id=p.id
         ORDER BY created_at DESC LIMIT 1
       ) pa ON true
       WHERE o.id=$1 AND o.customer_id=$2
       LIMIT 1`,
      [purchaseOrderId, customerId],
    );
    const order = result.rows[0];
    if (!order) throw new NotFoundException("Wallet purchase order was not found.");

    return {
      purchaseOrderId: order.id,
      orderNumber: order.order_number,
      coins: Number(order.coin_amount),
      amountPaise: Number(order.amount_paise),
      currency: order.currency,
      status: order.order_status,
      paymentStatus: order.payment_status,
      attemptStatus: order.attempt_status,
      coinsCredited: order.coins_credited,
      paidAt: order.paid_at,
      createdAt: order.created_at,
      actionRequired: order.payment_status === "needs_reconciliation" ||
        order.attempt_status === "needs_reconciliation" ||
        order.attempt_status === "unknown",
    };
  }
}
