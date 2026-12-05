import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { DatabaseModule } from "../database/database.module";
import { CoinCheckoutService } from "./coin-checkout.service";
import { CoinPurchaseService } from "./coin-purchase.service";
import { CoinWalletController, PaymentWebhookController } from "./coin-wallet.controller";
import { CoinWalletService } from "./coin-wallet.service";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CoinWalletController, PaymentWebhookController],
  providers: [CoinWalletService, CoinPurchaseService, CoinCheckoutService, CustomerAuthGuard],
  exports: [CoinWalletService, CoinPurchaseService, CoinCheckoutService],
})
export class CoinWalletModule {}
