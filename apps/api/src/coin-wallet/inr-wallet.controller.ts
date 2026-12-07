import { BadRequestException, Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { InrWalletCheckoutService } from "./inr-wallet-checkout.service";
import { InrWalletService } from "./inr-wallet.service";

@Controller("customer/inr-wallet")
@UseGuards(CustomerAuthGuard)
export class InrWalletController {
  constructor(
    private readonly wallet: InrWalletService,
    private readonly checkout: InrWalletCheckoutService,
  ) {}

  @Get()
  getBalance(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.getBalance(request.customerUser.id);
  }

  @Get("packages")
  listPackages() {
    return this.wallet.listActivePackages();
  }

  @Get("orders")
  listTopupOrders(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.listTopupOrders(request.customerUser.id);
  }

  @Post("orders")
  createTopupOrder(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { packageId?: string },
    @Headers("idempotency-key") idempotencyKey: string,
  ) {
    return this.wallet.createTopupOrder(request.customerUser.id, body?.packageId ?? "", idempotencyKey ?? "");
  }

  @Post("checkout")
  createCheckout(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { topupOrderId?: string },
  ) {
    return this.checkout.createCheckout(request.customerUser.id, body?.topupOrderId ?? "");
  }

  @Post("orders/:orderId/reconcile")
  reconcileOrder(@Req() request: { customerUser: { id: string } }, @Param("orderId") orderId: string) {
    return this.checkout.reconcile(request.customerUser.id, orderId);
  }

  @Get("transactions")
  listTransactions(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.listTransactions(request.customerUser.id);
  }
}

@Controller("webhooks")
export class InrWalletPaymentWebhookController {
  constructor(private readonly checkout: InrWalletCheckoutService) {}

  @Post("cashfree-inr")
  cashfreeInr(
    @Req() request: { rawBody?: Buffer },
    @Headers("x-webhook-signature") signature: string,
    @Headers("x-webhook-timestamp") timestamp: string,
  ) {
    if (!Buffer.isBuffer(request.rawBody)) {
      throw new BadRequestException("Raw webhook body is unavailable; signature cannot be verified.");
    }
    return this.checkout.handleWebhook({ rawBody: request.rawBody, signature: signature ?? "", timestamp: timestamp ?? "" });
  }
}
