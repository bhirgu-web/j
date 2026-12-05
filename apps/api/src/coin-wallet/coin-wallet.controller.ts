import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CoinWalletService } from "./coin-wallet.service";

@Controller("customer/wallet")
@UseGuards(CustomerAuthGuard)
export class CoinWalletController {
  constructor(private readonly wallet: CoinWalletService) {}

  @Get()
  getBalance(@Req() request: { customerUser: { id: string } }) {
    return this.wallet.getBalance(request.customerUser.id);
  }

  @Get("packages")
  listPackages() {
    return this.wallet.listActivePackages();
  }
}
