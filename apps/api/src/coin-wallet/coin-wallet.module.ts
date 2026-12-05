import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { DatabaseModule } from "../database/database.module";
import { CoinCheckoutService } from "./coin-checkout.service";
import { CoinPurchaseService } from "./coin-purchase.service";
import { CoinWalletController, PaymentWebhookController } from "./coin-wallet.controller";
import { CoinWalletService } from "./coin-wallet.service";
import { CoinPackageAdminController } from "./coin-package-admin.controller";
import { CoinPackageAdminService } from "./coin-package-admin.service";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CoinWalletController, PaymentWebhookController, CoinPackageAdminController],
  providers: [CoinWalletService, CoinPurchaseService, CoinCheckoutService, CoinPackageAdminService, CustomerAuthGuard, AdminAuthGuard, AdminPermissionGuard],
  exports: [CoinWalletService, CoinPurchaseService, CoinCheckoutService],
})
export class CoinWalletModule {}
