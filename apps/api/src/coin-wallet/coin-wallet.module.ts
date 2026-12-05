import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { DatabaseModule } from "../database/database.module";
import { CoinWalletController } from "./coin-wallet.controller";
import { CoinWalletService } from "./coin-wallet.service";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CoinWalletController],
  providers: [CoinWalletService, CustomerAuthGuard],
  exports: [CoinWalletService],
})
export class CoinWalletModule {}
