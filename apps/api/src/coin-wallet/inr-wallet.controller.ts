import { Body, Controller, Get, Headers, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { InrWalletService } from "./inr-wallet.service";

@Controller("customer/inr-wallet")
@UseGuards(CustomerAuthGuard)
export class InrWalletController {
  constructor(private readonly wallet: InrWalletService) {}

  @Get()
  getBalance(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.getBalance(request.customerUser.id);
  }

  @Get("packages")
  listPackages() {
    return this.wallet.listActivePackages();
  }

  @Post("orders")
  createTopupOrder(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { packageId?: string },
    @Headers("idempotency-key") idempotencyKey: string,
  ) {
    return this.wallet.createTopupOrder(
      request.customerUser.id,
      body?.packageId ?? "",
      idempotencyKey ?? "",
    );
  }

  @Get("transactions")
  listTransactions(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.listTransactions(request.customerUser.id);
  }
}
