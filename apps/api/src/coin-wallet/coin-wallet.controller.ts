import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CoinCheckoutService } from "./coin-checkout.service";
import { CoinPurchaseService } from "./coin-purchase.service";
import { CoinWalletService } from "./coin-wallet.service";

@Controller("customer/wallet")
@UseGuards(CustomerAuthGuard)
export class CoinWalletController {
  constructor(
    private readonly wallet: CoinWalletService,
    private readonly purchases: CoinPurchaseService,
    private readonly checkout: CoinCheckoutService,
  ) {}

  @Get()
  getBalance(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.getBalance(request.customerUser.id);
  }

  @Get("packages")
  listPackages() {
    return this.wallet.listActivePackages();
  }

  @Post("orders")
  createPurchaseOrder(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { packageId?: string },
    @Headers("idempotency-key") idempotencyKey: string,
  ) {
    return this.purchases.createOrder(request.customerUser.id, body?.packageId ?? "", idempotencyKey ?? "");
  }

  @Get("orders")
  listPurchaseOrders(@Req() request: { customerUser: { id: string } }) {
    return this.purchases.listOrders(request.customerUser.id);
  }

  @Get("orders/:orderId")
  getPurchaseOrderStatus(
    @Req() request: { customerUser: { id: string } },
    @Param("orderId") orderId: string,
  ) {
    return this.purchases.getOrderStatus(request.customerUser.id, orderId);
  }

  @Post("orders/:orderId/reconcile")
  reconcilePurchaseOrder(
    @Req() request: { customerUser: { id: string } },
    @Param("orderId") orderId: string,
  ) {
    return this.checkout.reconcileCashfreePurchase(request.customerUser.id, orderId);
  }

  @Get("transactions")
  listTransactions(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.listTransactions(request.customerUser.id);
  }

  @Post("checkout")
  createCheckout(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { purchaseOrderId?: string },
    @Headers("idempotency-key") idempotencyKey: string,
  ) {
    return this.checkout.createCashfreeCheckout(
      request.customerUser.id,
      body?.purchaseOrderId ?? "",
      idempotencyKey ?? "",
    );
  }
}

@Controller("webhooks")
export class PaymentWebhookController {
  constructor(private readonly checkout: CoinCheckoutService) {}

  @Post("cashfree")
  async cashfree(@Req() request: { rawBody?: Buffer }, @Headers("x-webhook-signature") signature: string, @Headers("x-webhook-timestamp") timestamp: string) {
    if (!Buffer.isBuffer(request.rawBody)) {
      throw new BadRequestException("Raw webhook body is unavailable; signature cannot be verified.");
    }
    return this.checkout.handleCashfreeWebhook({
      rawBody: request.rawBody,
      signature: signature ?? "",
      timestamp: timestamp ?? "",
    });
  }
}
