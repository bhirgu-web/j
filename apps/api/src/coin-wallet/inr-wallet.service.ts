import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";

type WalletRow = { id: string; customer_id: string; balance_paise: string; version: string };
type LedgerRow = {
  id: string; direction: string; reason: string; amount_paise: string;
  balance_after_paise: string; idempotency_key: string; created_at?: Date | string;
};

@Injectable()
export class InrWalletService {
  constructor(private readonly database: DatabaseService) {}

  private assertIdempotencyKey(value: string): void {
    if (!value || value.length > 200 || !/^[A-Za-z0-9._:-]+$/.test(value)) {
      throw new BadRequestException("A valid Idempotency-Key header is required.");
    }
  }

  private assertPositivePaise(value: number): void {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new BadRequestException("Amount must be a positive integer number of paise.");
    }
  }

  private async getOrCreateWallet(client: PoolClient, customerId: string): Promise<WalletRow> {
    await client.query(
      "INSERT INTO inr_wallets(customer_id) VALUES($1) ON CONFLICT(customer_id) DO NOTHING",
      [customerId],
    );
    const result = await client.query<WalletRow>(
      "SELECT id,customer_id,balance_paise,version FROM inr_wallets WHERE customer_id=$1 FOR UPDATE",
      [customerId],
    );
    if (!result.rows[0]) throw new NotFoundException("INR Wallet could not be created.");
    return result.rows[0];
  }

  async getBalance(customerId: string) {
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const wallet = await this.getOrCreateWallet(client, customerId);
      await client.query("COMMIT");
      return {
        walletId: wallet.id,
        balancePaise: Number(wallet.balance_paise),
        balanceRupees: Number(wallet.balance_paise) / 100,
        currency: "INR",
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listActivePackages() {
    const result = await this.database.query(
      `SELECT id,code,display_name,description,amount_paise,currency
       FROM wallet_topup_packages WHERE is_active=true
       ORDER BY amount_paise ASC,code ASC`,
    );
    return result.rows.map((row) => ({
      ...row,
      amountPaise: Number(row.amount_paise),
      amountRupees: Number(row.amount_paise) / 100,
      currency: "INR",
    }));
  }

  async createTopupOrder(customerId: string, packageId: string, idempotencyKey: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(packageId)) {
      throw new BadRequestException("A valid INR recharge package is required.");
    }
    this.assertIdempotencyKey(idempotencyKey);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const existing = await client.query<{
        id: string; order_number: string; customer_id: string; package_id: string;
        amount_paise: string; currency: string; status: string; created_at: Date | string;
      }>(
        `SELECT id,order_number,customer_id,package_id,amount_paise,currency,status,created_at
         FROM wallet_topup_orders WHERE idempotency_key=$1 FOR UPDATE`,
        [idempotencyKey],
      );
      if (existing.rows[0]) {
        const order = existing.rows[0];
        if (order.customer_id !== customerId || order.package_id !== packageId) {
          throw new ConflictException("Idempotency key was already used for a different recharge order.");
        }
        await client.query("COMMIT");
        return this.orderResponse(order, true);
      }

      const packageResult = await client.query<{
        id: string; amount_paise: string; currency: string;
      }>(
        "SELECT id,amount_paise,currency FROM wallet_topup_packages WHERE id=$1 AND is_active=true FOR SHARE",
        [packageId],
      );
      const topupPackage = packageResult.rows[0];
      if (!topupPackage) throw new NotFoundException("This INR recharge package is unavailable.");

      const inserted = await client.query<{
        id: string; order_number: string; customer_id: string; package_id: string;
        amount_paise: string; currency: string; status: string; created_at: Date | string;
      }>(
        `INSERT INTO wallet_topup_orders
          (order_number,customer_id,package_id,amount_paise,currency,status,idempotency_key)
         VALUES($1,$2,$3,$4,'INR','pending',$5)
         ON CONFLICT(idempotency_key) DO NOTHING
         RETURNING id,order_number,customer_id,package_id,amount_paise,currency,status,created_at`,
        [`KPFJ-WR-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,customerId,packageId,topupPackage.amount_paise,idempotencyKey],
      );
      let order = inserted.rows[0];
      let duplicate = false;
      if (!order) {
        const raced = await client.query<{
          id: string; order_number: string; customer_id: string; package_id: string;
          amount_paise: string; currency: string; status: string; created_at: Date | string;
        }>(
          `SELECT id,order_number,customer_id,package_id,amount_paise,currency,status,created_at
           FROM wallet_topup_orders WHERE idempotency_key=$1 FOR UPDATE`,
          [idempotencyKey],
        );
        order = raced.rows[0];
        if (!order || order.customer_id !== customerId || order.package_id !== packageId) {
          throw new ConflictException("Recharge order was concurrently created with different details.");
        }
        duplicate = true;
      }
      await client.query("COMMIT");
      return this.orderResponse(order, duplicate);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  private orderResponse(order: {
    id: string; order_number: string; package_id: string; amount_paise: string;
    currency: string; status: string; created_at: Date | string;
  }, duplicate: boolean) {
    return {
      id: order.id,
      orderNumber: order.order_number,
      packageId: order.package_id,
      amountPaise: Number(order.amount_paise),
      amountRupees: Number(order.amount_paise) / 100,
      currency: "INR",
      status: order.status,
      createdAt: order.created_at,
      duplicate,
    };
  }

  /**
   * Internal trusted-payment hook. Caller must invoke this only after the
   * payment subsystem has verified provider capture, amount and INR currency.
   * This method independently rechecks the persisted payment and captured
   * provider attempt before posting the one-time wallet credit.
   */
  async creditCapturedTopup(input: {
    customerId: string;
    topupOrderId: string;
    paymentId: string;
    idempotencyKey: string;
  }) {
    this.assertIdempotencyKey(input.idempotencyKey);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const orderResult = await client.query<{
        id: string; customer_id: string; amount_paise: string; currency: string; status: string;
      }>(
        "SELECT id,customer_id,amount_paise,currency,status FROM wallet_topup_orders WHERE id=$1 FOR UPDATE",
        [input.topupOrderId],
      );
      const order = orderResult.rows[0];
      if (!order || order.customer_id !== input.customerId) {
        throw new NotFoundException("INR recharge order not found.");
      }

      const prior = await client.query<LedgerRow & { customer_id: string; topup_order_id: string | null }>(
        `SELECT id,customer_id,topup_order_id,direction,reason,amount_paise,balance_after_paise,idempotency_key
         FROM inr_wallet_transactions
         WHERE topup_order_id=$1 AND reason='recharge'`,
        [input.topupOrderId],
      );
      if (prior.rows[0]) {
        const existing = prior.rows[0];
        if (existing.customer_id !== input.customerId || existing.direction !== "credit" ||
            existing.amount_paise !== order.amount_paise) {
          throw new ConflictException("Existing recharge ledger entry does not match this order.");
        }
        await client.query("COMMIT");
        return {
          transactionId: existing.id,
          creditedPaise: Number(existing.amount_paise),
          balanceAfterPaise: Number(existing.balance_after_paise),
          balanceAfterRupees: Number(existing.balance_after_paise) / 100,
          duplicate: true,
        };
      }
      if (!["pending", "needs_reconciliation", "failed"].includes(order.status)) {
        throw new ConflictException("INR recharge order is not payable or reconcilable.");
      }

      const paymentResult = await client.query<{
        id: string; customer_id: string; wallet_topup_order_id: string | null;
        purpose: string; status: string; amount_paise: string; currency: string;
      }>(
        `SELECT id,customer_id,wallet_topup_order_id,purpose,status,amount_paise,currency
         FROM payments WHERE id=$1 FOR UPDATE`,
        [input.paymentId],
      );
      const payment = paymentResult.rows[0];
      if (!payment || payment.customer_id !== input.customerId ||
          payment.wallet_topup_order_id !== order.id || payment.purpose !== "wallet_topup" ||
          payment.status !== "captured" || payment.amount_paise !== order.amount_paise ||
          payment.currency !== "INR" || order.currency !== "INR") {
        throw new ConflictException("A matching captured INR recharge payment could not be verified.");
      }

      const attemptResult = await client.query<{ id: string; provider: string; status: string; provider_payment_id: string | null }>(
        `SELECT id,provider,status,provider_payment_id FROM payment_attempts
         WHERE payment_id=$1 AND status='captured'
         ORDER BY completed_at DESC NULLS LAST,created_at DESC LIMIT 1 FOR UPDATE`,
        [payment.id],
      );
      const attempt = attemptResult.rows[0];
      if (!attempt || !["cashfree", "razorpay"].includes(attempt.provider) || !attempt.provider_payment_id) {
        throw new ConflictException("The original captured payment provider could not be verified.");
      }

      const wallet = await this.getOrCreateWallet(client, input.customerId);
      const nextBalance = BigInt(wallet.balance_paise) + BigInt(order.amount_paise);
      if (nextBalance > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new ConflictException("INR Wallet balance limit reached.");
      }
      await client.query(
        "UPDATE inr_wallets SET balance_paise=$1,version=version+1,updated_at=now() WHERE id=$2",
        [nextBalance.toString(), wallet.id],
      );
      const ledger = await client.query<LedgerRow>(
        `INSERT INTO inr_wallet_transactions
          (wallet_id,customer_id,direction,reason,amount_paise,balance_after_paise,
           topup_order_id,payment_id,idempotency_key,metadata)
         VALUES($1,$2,'credit','recharge',$3,$4,$5,$6,$7,$8::jsonb)
         RETURNING id,direction,reason,amount_paise,balance_after_paise,idempotency_key`,
        [wallet.id,input.customerId,order.amount_paise,nextBalance.toString(),order.id,payment.id,
          input.idempotencyKey,JSON.stringify({provider:attempt.provider,paymentAttemptId:attempt.id})],
      );
      await client.query(
        "UPDATE wallet_topup_orders SET status='paid',paid_at=now(),updated_at=now() WHERE id=$1",
        [order.id],
      );
      await client.query("COMMIT");
      return {
        transactionId: ledger.rows[0].id,
        creditedPaise: Number(order.amount_paise),
        balanceAfterPaise: Number(nextBalance),
        balanceAfterRupees: Number(nextBalance) / 100,
        duplicate: false,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Internal billing primitive. A trusted worker supplies a snapshotted price
   * and a unique session/minute idempotency key. The booking/session and wallet
   * are locked in one transaction so concurrent ticks cannot overspend.
   */
  async debitConsultationMinute(input: {
    customerId: string;
    bookingId: string;
    amountPaise: number;
    idempotencyKey: string;
    billingPeriodEndAt: Date;
  }) {
    this.assertPositivePaise(input.amountPaise);
    if(!(input.billingPeriodEndAt instanceof Date)||!Number.isFinite(input.billingPeriodEndAt.getTime()))
      throw new BadRequestException("A valid consultation billing period end time is required.");
    this.assertIdempotencyKey(input.idempotencyKey);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const bookingResult = await client.query<{ customer_id: string; status: string }>(
        "SELECT customer_id,status FROM bookings WHERE id=$1 FOR UPDATE",
        [input.bookingId],
      );
      const booking = bookingResult.rows[0];
      if (!booking || booking.customer_id !== input.customerId) {
        throw new NotFoundException("Consultation booking not found.");
      }
      const prior = await client.query<LedgerRow & { customer_id: string; booking_id: string | null }>(
        `SELECT id,customer_id,booking_id,direction,reason,amount_paise,balance_after_paise,idempotency_key
         FROM inr_wallet_transactions WHERE idempotency_key=$1`,
        [input.idempotencyKey],
      );
      if (prior.rows[0]) {
        const existing = prior.rows[0];
        if (existing.customer_id !== input.customerId || existing.booking_id !== input.bookingId ||
            existing.reason !== "consultation_minute" || existing.direction !== "debit" ||
            Number(existing.amount_paise) !== input.amountPaise) {
          throw new ConflictException("Idempotency key was already used for a different wallet debit.");
        }
        await client.query("COMMIT");
        return {
          transactionId: existing.id, debitedPaise: Number(existing.amount_paise),
          balanceAfterPaise: Number(existing.balance_after_paise),
          balanceAfterRupees: Number(existing.balance_after_paise) / 100,
          duplicate: true, stopRequired: BigInt(existing.balance_after_paise) < BigInt(input.amountPaise),
          stopReason: BigInt(existing.balance_after_paise) < BigInt(input.amountPaise) ? "balance_insufficient_for_next_minute" : null,
        };
      }
      if (booking.status !== "in_progress") {
        throw new ConflictException("INR Wallet can only be debited for an active consultation.");
      }
      const session = await client.query<{ id: string; inr_rate_snapshot: Record<string,unknown>|null; last_billed_at: Date|string|null }>(
        "SELECT id,inr_rate_snapshot,last_billed_at FROM consultation_coin_sessions WHERE booking_id=$1 AND customer_id=$2 AND status='active' FOR UPDATE",
        [input.bookingId,input.customerId],
      );
      const activeSession=session.rows[0];
      if (!activeSession?.inr_rate_snapshot) throw new ConflictException("An active INR-priced consultation session is required.");
      const sessionRate=activeSession.inr_rate_snapshot;
      if(sessionRate.currency!=="INR"||sessionRate.pricingMethod!=="per_minute"||
         !Number.isSafeInteger(sessionRate.pricePaise)||Number(sessionRate.pricePaise)!==input.amountPaise){
        throw new ConflictException("INR minute debit does not match the active session's immutable pricing snapshot.");
      }
      if(!activeSession.last_billed_at)throw new ConflictException("Active INR session has no billing cursor.");
      const lastBilledAt=new Date(activeSession.last_billed_at);
      if(!Number.isFinite(lastBilledAt.getTime())||input.billingPeriodEndAt.getTime()!==lastBilledAt.getTime()+60_000)
        throw new ConflictException("INR billing period does not match the session's next unbilled minute.");

      const walletResult = await client.query<WalletRow>(
        "SELECT id,customer_id,balance_paise,version FROM inr_wallets WHERE customer_id=$1 FOR UPDATE",
        [input.customerId],
      );
      const wallet = walletResult.rows[0];
      const currentBalance = BigInt(wallet?.balance_paise ?? "0");
      if (!wallet || currentBalance < BigInt(input.amountPaise)) {
        await client.query("COMMIT");
        return {
          transactionId: null, debitedPaise: 0, balanceAfterPaise: Number(currentBalance),
          balanceAfterRupees: Number(currentBalance) / 100, duplicate: false,
          stopRequired: true, stopReason: "balance_exhausted",
        };
      }
      const nextBalance = currentBalance - BigInt(input.amountPaise);
      await client.query(
        "UPDATE inr_wallets SET balance_paise=$1,version=version+1,updated_at=now() WHERE id=$2",
        [nextBalance.toString(),wallet.id],
      );
      const inserted = await client.query<LedgerRow>(
        `INSERT INTO inr_wallet_transactions
          (wallet_id,customer_id,direction,reason,amount_paise,balance_after_paise,booking_id,idempotency_key,metadata)
         VALUES($1,$2,'debit','consultation_minute',$3,$4,$5,$6,'{}'::jsonb)
         RETURNING id,direction,reason,amount_paise,balance_after_paise,idempotency_key`,
        [wallet.id,input.customerId,String(input.amountPaise),nextBalance.toString(),input.bookingId,input.idempotencyKey],
      );
      const cursorUpdate=await client.query(
        "UPDATE consultation_coin_sessions SET last_billed_at=$1,version=version+1,updated_at=now() WHERE id=$2 AND status='active'",
        [input.billingPeriodEndAt,activeSession.id],
      );
      if(cursorUpdate.rowCount!==1)throw new ConflictException("INR session billing cursor could not be advanced safely.");
      await client.query("COMMIT");
      return {
        transactionId: inserted.rows[0].id, debitedPaise: input.amountPaise,
        balanceAfterPaise: Number(nextBalance), balanceAfterRupees: Number(nextBalance) / 100,
        duplicate: false, stopRequired: nextBalance < BigInt(input.amountPaise),
        stopReason: nextBalance < BigInt(input.amountPaise) ? "balance_insufficient_for_next_minute" : null,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async listTopupOrders(customerId: string) {
    const result = await this.database.query<{
      id:string; order_number:string; amount_paise:string; currency:string; status:string; created_at:Date|string; paid_at:Date|string|null;
    }>(
      `SELECT id,order_number,amount_paise,currency,status,created_at,paid_at
       FROM wallet_topup_orders WHERE customer_id=$1
       ORDER BY created_at DESC,id DESC LIMIT 50`,
      [customerId],
    );
    return result.rows.map((row)=>({
      id:row.id,orderNumber:row.order_number,amountPaise:Number(row.amount_paise),
      amountRupees:Number(row.amount_paise)/100,currency:"INR",status:row.status,
      createdAt:row.created_at,paidAt:row.paid_at,
    }));
  }

  async listTransactions(customerId: string) {
    const result = await this.database.query<LedgerRow>(
      `SELECT id,direction,reason,amount_paise,balance_after_paise,idempotency_key,created_at
       FROM inr_wallet_transactions WHERE customer_id=$1
       ORDER BY created_at DESC,id DESC LIMIT 100`,
      [customerId],
    );
    return result.rows.map((row) => ({
      id: row.id, direction: row.direction, reason: row.reason,
      amountPaise: Number(row.amount_paise), amountRupees: Number(row.amount_paise) / 100,
      balanceAfterPaise: Number(row.balance_after_paise),
      balanceAfterRupees: Number(row.balance_after_paise) / 100,
      createdAt: row.created_at,
    }));
  }
}
