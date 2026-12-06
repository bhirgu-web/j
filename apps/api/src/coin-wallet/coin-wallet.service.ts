import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";

type WalletRow = { id: string; customer_id: string; balance_coins: string; version: string };
type TransactionRow = { id: string; direction: string; reason: string; amount_coins: string; balance_after: string; idempotency_key: string };

@Injectable()
export class CoinWalletService {
  constructor(private readonly database: DatabaseService) {}

  private assertPositiveCoins(value: number): void {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new BadRequestException("Coin amount must be a positive safe integer.");
    }
  }

  private async getOrCreateWallet(client: PoolClient, customerId: string): Promise<WalletRow> {
    await client.query(
      "INSERT INTO coin_wallets(customer_id) VALUES($1) ON CONFLICT(customer_id) DO NOTHING",
      [customerId],
    );
    const result = await client.query<WalletRow>(
      "SELECT id,customer_id,balance_coins,version FROM coin_wallets WHERE customer_id=$1 FOR UPDATE",
      [customerId],
    );
    if (!result.rows[0]) throw new NotFoundException("Coin wallet could not be created.");
    return result.rows[0];
  }

  async getBalance(customerId: string) {
    const client = await this.database.getPool().connect();
    try {
      const wallet = await this.getOrCreateWallet(client, customerId);
      return {
        balanceCoins: Number(wallet.balance_coins),
        currency: "COIN",
        updatedAt: new Date().toISOString(),
      };
    } finally {
      client.release();
    }
  }

  async listActivePackages() {
    const result = await this.database.query(
      `SELECT id,code,display_name,description,coin_amount,price_paise,currency
       FROM coin_packages WHERE is_active=true ORDER BY price_paise ASC,coin_amount ASC`,
    );
    return result.rows.map((row) => ({
      ...row,
      coinAmount: Number(row.coin_amount),
      priceRupees: Number(row.price_paise) / 100,
      pricePaise: Number(row.price_paise),
    }));
  }

  /**
   * Credits coins only after the trusted payment subsystem has marked the
   * matching wallet top-up payment as captured. This method never trusts a
   * client-supplied payment-success flag or coin quantity.
   */
  async creditCapturedPurchase(input: {
    customerId: string;
    purchaseOrderId: string;
    paymentId: string;
    idempotencyKey: string;
  }) {
    if (!input.idempotencyKey || input.idempotencyKey.length > 200) {
      throw new BadRequestException("A valid idempotency key is required.");
    }
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const prior = await client.query<TransactionRow & { customer_id: string; coin_purchase_order_id: string | null }>(
        "SELECT id,customer_id,coin_purchase_order_id,direction,reason,amount_coins,balance_after,idempotency_key FROM coin_transactions WHERE idempotency_key=$1",
        [input.idempotencyKey],
      );
      if (prior.rows[0]) {
        const existing = prior.rows[0];
        if (existing.customer_id !== input.customerId || existing.coin_purchase_order_id !== input.purchaseOrderId || existing.reason !== "purchase" || existing.direction !== "credit") {
          throw new ConflictException("Idempotency key was already used for a different wallet operation.");
        }
        await client.query("COMMIT");
        return { transactionId: existing.id, creditedCoins: Number(existing.amount_coins), balanceAfter: Number(existing.balance_after), duplicate: true };
      }

      const orderResult = await client.query<{
        id: string; customer_id: string; coin_amount: string; amount_paise: string; status: string;
      }>(
        "SELECT id,customer_id,coin_amount,amount_paise,status FROM coin_purchase_orders WHERE id=$1 FOR UPDATE",
        [input.purchaseOrderId],
      );
      const order = orderResult.rows[0];
      if (!order || order.customer_id !== input.customerId) throw new NotFoundException("Wallet purchase order not found.");
      // Recheck after acquiring the order lock so concurrent webhook retries are idempotent.
      const lockedPrior = await client.query<TransactionRow & { customer_id: string; coin_purchase_order_id: string | null }>(
        "SELECT id,customer_id,coin_purchase_order_id,direction,reason,amount_coins,balance_after,idempotency_key FROM coin_transactions WHERE idempotency_key=$1",
        [input.idempotencyKey],
      );
      if (lockedPrior.rows[0]) {
        const existing = lockedPrior.rows[0];
        if (existing.customer_id !== input.customerId || existing.coin_purchase_order_id !== input.purchaseOrderId || existing.reason !== "purchase" || existing.direction !== "credit") {
          throw new ConflictException("Idempotency key was already used for a different wallet operation.");
        }
        await client.query("COMMIT");
        return { transactionId: existing.id, creditedCoins: Number(existing.amount_coins), balanceAfter: Number(existing.balance_after), duplicate: true };
      }
      if (order.status === "paid") throw new ConflictException("This wallet purchase has already been credited.");
      if (order.status !== "pending") throw new ConflictException("This wallet purchase is not payable.");

      const paymentResult = await client.query<{
        id: string; customer_id: string; coin_purchase_order_id: string | null; purpose: string; status: string; amount_paise: string;
      }>(
        "SELECT id,customer_id,coin_purchase_order_id,purpose,status,amount_paise FROM payments WHERE id=$1 FOR UPDATE",
        [input.paymentId],
      );
      const payment = paymentResult.rows[0];
      if (
        !payment || payment.customer_id !== input.customerId ||
        payment.coin_purchase_order_id !== order.id || payment.purpose !== "coin_purchase" ||
        payment.status !== "captured" || payment.amount_paise !== order.amount_paise
      ) {
        throw new ConflictException("A matching captured wallet payment could not be verified.");
      }

      const wallet = await this.getOrCreateWallet(client, input.customerId);
      const nextBalance = BigInt(wallet.balance_coins) + BigInt(order.coin_amount);
      if (nextBalance > BigInt(Number.MAX_SAFE_INTEGER)) throw new ConflictException("Wallet balance limit reached.");
      await client.query(
        "UPDATE coin_wallets SET balance_coins=$1,version=version+1,updated_at=now() WHERE id=$2",
        [nextBalance.toString(), wallet.id],
      );
      const transaction = await client.query<TransactionRow>(
        `INSERT INTO coin_transactions(wallet_id,customer_id,direction,reason,amount_coins,balance_after,
          coin_purchase_order_id,payment_id,idempotency_key)
         VALUES($1,$2,'credit','purchase',$3,$4,$5,$6,$7)
         RETURNING id,direction,reason,amount_coins,balance_after,idempotency_key`,
        [wallet.id,input.customerId,order.coin_amount,nextBalance.toString(),order.id,payment.id,input.idempotencyKey],
      );
      await client.query("UPDATE coin_purchase_orders SET status='paid',paid_at=now(),updated_at=now() WHERE id=$1", [order.id]);
      await client.query("COMMIT");
      return { transactionId: transaction.rows[0].id, creditedCoins: Number(order.coin_amount), balanceAfter: Number(nextBalance), duplicate: false };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Consultation-only debit. The booking must already be in progress and have
   * an active coin session. Row locking serializes concurrent spending.
   */
  async spendForConsultation(input: {
    customerId: string;
    bookingId: string;
    amountCoins: number;
    idempotencyKey: string;
    billingPeriodEndAt: Date;
  }) {
    this.assertPositiveCoins(input.amountCoins);
    if (!(input.billingPeriodEndAt instanceof Date) || !Number.isFinite(input.billingPeriodEndAt.getTime())) throw new BadRequestException("A valid billing period end time is required.");
    if (!input.idempotencyKey || input.idempotencyKey.length > 200) {
      throw new BadRequestException("A valid idempotency key is required.");
    }
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const prior = await client.query<TransactionRow & { customer_id: string; booking_id: string | null }>(
        "SELECT id,customer_id,booking_id,direction,reason,amount_coins,balance_after,idempotency_key FROM coin_transactions WHERE idempotency_key=$1",
        [input.idempotencyKey],
      );
      if (prior.rows[0]) {
        const existing = prior.rows[0];
        if (
          existing.customer_id !== input.customerId || existing.booking_id !== input.bookingId ||
          existing.reason !== "consultation_spend" || existing.direction !== "debit" ||
          Number(existing.amount_coins) !== input.amountCoins
        ) throw new ConflictException("Idempotency key was already used for a different wallet operation.");
        await client.query("COMMIT");
        return {
          transactionId: existing.id, debitedCoins: Number(existing.amount_coins),
          balanceAfter: Number(existing.balance_after), duplicate: true,
          stopRequired: existing.balance_after === "0",
          stopReason: existing.balance_after === "0" ? "balance_exhausted" : null,
        };
      }

      const bookingResult = await client.query<{ customer_id: string; status: string }>(
        "SELECT customer_id,status FROM bookings WHERE id=$1 FOR UPDATE",
        [input.bookingId],
      );
      const booking = bookingResult.rows[0];
      if (!booking || booking.customer_id !== input.customerId) throw new NotFoundException("Consultation booking not found.");
      // Recheck after locking the booking to prevent duplicate concurrent billing ticks.
      const lockedPrior = await client.query<TransactionRow & { customer_id: string; booking_id: string | null }>(
        "SELECT id,customer_id,booking_id,direction,reason,amount_coins,balance_after,idempotency_key FROM coin_transactions WHERE idempotency_key=$1",
        [input.idempotencyKey],
      );
      if (lockedPrior.rows[0]) {
        const existing = lockedPrior.rows[0];
        if (
          existing.customer_id !== input.customerId || existing.booking_id !== input.bookingId ||
          existing.reason !== "consultation_spend" || existing.direction !== "debit" ||
          Number(existing.amount_coins) !== input.amountCoins
        ) throw new ConflictException("Idempotency key was already used for a different wallet operation.");
        await client.query("COMMIT");
        return {
          transactionId: existing.id, debitedCoins: Number(existing.amount_coins),
          balanceAfter: Number(existing.balance_after), duplicate: true,
          stopRequired: existing.balance_after === "0",
          stopReason: existing.balance_after === "0" ? "balance_exhausted" : null,
        };
      }
      if (booking.status !== "in_progress") throw new ConflictException("Coins can only be spent on an active consultation.");
      const session = await client.query<{id:string}>(
        "SELECT id FROM consultation_coin_sessions WHERE booking_id=$1 AND customer_id=$2 AND status='active' FOR UPDATE",
        [input.bookingId,input.customerId],
      );
      if (!session.rowCount || !session.rows[0]) throw new ConflictException("An active coin consultation session is required.");

      const wallet = await this.getOrCreateWallet(client, input.customerId);
      const balance = BigInt(wallet.balance_coins);
      const debit = BigInt(input.amountCoins);
      if (balance < debit) {
        await client.query(
          `UPDATE consultation_coin_sessions
           SET status='ended',ended_at=now(),stop_reason='balance_exhausted',version=version+1,updated_at=now()
           WHERE booking_id=$1 AND customer_id=$2 AND status='active'`,
          [input.bookingId,input.customerId],
        );
        await client.query(
          "UPDATE bookings SET status='completed',updated_at=now() WHERE id=$1 AND status='in_progress'",
          [input.bookingId],
        );
        await client.query(
          "INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload) VALUES($1,$2,$3,'balance_exhausted',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING",
          [session.rows[0].id,input.bookingId,input.customerId,"session:"+session.rows[0].id+":balance_exhausted",JSON.stringify({balanceAfter:Number(balance),reason:"insufficient_for_next_billing_unit"})],
        );
        await client.query("COMMIT");
        return {
          transactionId: null, debitedCoins: 0, balanceAfter: Number(balance),
          duplicate: false, stopRequired: true, stopReason: "balance_exhausted",
        };
      }
      const nextBalance = balance - debit;
      await client.query(
        "UPDATE coin_wallets SET balance_coins=$1,version=version+1,updated_at=now() WHERE id=$2",
        [nextBalance.toString(),wallet.id],
      );
      const transaction = await client.query<TransactionRow>(
        `INSERT INTO coin_transactions(wallet_id,customer_id,direction,reason,amount_coins,balance_after,
          booking_id,idempotency_key)
         VALUES($1,$2,'debit','consultation_spend',$3,$4,$5,$6)
         RETURNING id,direction,reason,amount_coins,balance_after,idempotency_key`,
        [wallet.id,input.customerId,input.amountCoins,nextBalance.toString(),input.bookingId,input.idempotencyKey],
      );
      await client.query(
        "UPDATE consultation_coin_sessions SET last_billed_at=$2,version=version+1,updated_at=now() WHERE id=$1 AND status='active'",
        [session.rows[0].id,input.billingPeriodEndAt],
      );
      const stopRequired = nextBalance === 0n;
      if (stopRequired) {
        await client.query(
          `UPDATE consultation_coin_sessions
           SET status='ended',ended_at=now(),stop_reason='balance_exhausted',version=version+1,updated_at=now()
           WHERE booking_id=$1 AND customer_id=$2 AND status='active'`,
          [input.bookingId,input.customerId],
        );
        await client.query(
          "UPDATE bookings SET status='completed',updated_at=now() WHERE id=$1 AND status='in_progress'",
          [input.bookingId],
        );
        await client.query(
          "INSERT INTO consultation_session_events(session_id,booking_id,customer_id,event_type,event_key,payload) VALUES($1,$2,$3,'balance_exhausted',$4,$5::jsonb) ON CONFLICT(event_key) DO NOTHING",
          [session.rows[0].id,input.bookingId,input.customerId,"session:"+session.rows[0].id+":balance_exhausted",JSON.stringify({balanceAfter:0,reason:"wallet_zero"})],
        );
      }
      await client.query("COMMIT");
      return {
        transactionId: transaction.rows[0].id, debitedCoins: input.amountCoins,
        balanceAfter: Number(nextBalance), duplicate: false, stopRequired,
        stopReason: stopRequired ? "balance_exhausted" : null,
      };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async listTransactions(customerId: string) {
    const result = await this.database.query(
      `SELECT id,direction,reason,amount_coins,balance_after,created_at
       FROM coin_transactions WHERE customer_id=$1
       ORDER BY created_at DESC LIMIT 50`,
      [customerId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      direction: row.direction,
      reason: row.reason,
      amountCoins: Number(row.amount_coins),
      balanceAfter: Number(row.balance_after),
      createdAt: row.created_at,
    }));
  }
}
