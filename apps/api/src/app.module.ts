import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";
import { AuthModule } from "./auth/auth.module";
import { WebsiteAdminModule } from "./website-admin/website-admin.module";
import { PanditModule } from "./pandits/pandit.module";
import { CustomerAuthModule } from "./auth/customer-auth.module";
import { CoinWalletModule } from "./coin-wallet/coin-wallet.module";
import { ExceptionalRefundReviewModule } from "./refund-review/refund-review.module";
import { AstrologyModule } from "./astrology/astrology.module";
import { JyotishiModule } from "./jyotishis/jyotishi.module";

@Module({
  imports: [DatabaseModule, AuthModule, CustomerAuthModule, WebsiteAdminModule, PanditModule, CoinWalletModule, ExceptionalRefundReviewModule, AstrologyModule, JyotishiModule],
  controllers: [HealthController],
})
export class AppModule {}
