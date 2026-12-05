import { Body, Controller, Get, Headers, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CoinPurchaseService } from "./coin-purchase.service";
import { CoinWalletService } from "./coin-wallet.service";

@Controller("customer/wallet")
@UseGuards(CustomerAuthGuard)
export class CoinWalletController {
  constructor(
    private readonly wallet: CoinWalletService,
    private readonly purchases: CoinPurchaseService,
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
}
