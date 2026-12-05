import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { DatabaseModule } from "../database/database.module";
import { CoinPurchaseService } from "./coin-purchase.service";
import { CoinWalletController } from "./coin-wallet.controller";
import { CoinWalletService } from "./coin-wallet.service";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CoinWalletController],
  providers: [CoinWalletService, CoinPurchaseService, CustomerAuthGuard],
  exports: [CoinWalletService, CoinPurchaseService],
})
export class CoinWalletModule {}
