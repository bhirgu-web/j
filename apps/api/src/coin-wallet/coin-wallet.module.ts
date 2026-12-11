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
import { InrWalletService } from "./inr-wallet.service";
import { InrWalletCheckoutService } from "./inr-wallet-checkout.service";
import { InrWalletController, InrWalletPaymentWebhookController } from "./inr-wallet.controller";
import { InrWalletPackageAdminController } from "./inr-wallet-package-admin.controller";
import { InrWalletPackageAdminService } from "./inr-wallet-package-admin.service";
import { ConsultationInrRateAdminController } from "./consultation-inr-rate-admin.controller";
import { ConsultationInrRateAdminService } from "./consultation-inr-rate-admin.service";
import { CoinPackageAdminController } from "./coin-package-admin.controller";
import { CoinPackageAdminService } from "./coin-package-admin.service";
import { ConsultationCoinRateAdminController } from "./consultation-coin-rate-admin.controller";
import { ConsultationCoinRateAdminService } from "./consultation-coin-rate-admin.service";
import { ConsultationBookingController } from "./consultation-booking.controller";
import { ConsultationBookingService } from "./consultation-booking.service";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { JyotishiAuthGuard } from "../auth/jyotishi-auth.guard";
import { CustomerConsultationSessionController, PanditConsultationSessionController } from "./consultation-session.controller";
import { ConsultationSessionService } from "./consultation-session.service";
import { ConsultationBillingWorker } from "./consultation-billing.worker";
import { ConsultationNotificationService } from "./consultation-notification.service";
import { CustomerConsultationNotificationController, PanditConsultationNotificationController, JyotishiConsultationNotificationController } from "./consultation-notification.controller";
import { ConsultationChatService } from "./consultation-chat.service";
import { CustomerConsultationChatController, PanditConsultationChatController } from "./consultation-chat.controller";
import { OneHundredMsProviderService } from "./100ms-provider.service";
import { CustomerConsultationMediaController, PanditConsultationMediaController } from "./100ms-provider.controller";
import { ConsultationTransportEnforcementWorker } from "./consultation-transport-enforcement.worker";
import { OneHundredMsWebhookController } from "./100ms-webhook.controller";
import { OneHundredMsWebhookService } from "./100ms-webhook.service";
import { PanditFinanceService } from "./pandit-finance.service";
import { BookingProviderIdentityService } from "./booking-provider-identity.service";
import { AdminPanditFinanceController, PanditOwnFinanceController } from "./pandit-finance.controller";
import { AdminProfessionalFinanceController } from "./professional-finance.controller";
import { ProfessionalFinanceReadService } from "./professional-finance-read.service";
import { ProfessionalSettlementService } from "./professional-settlement.service";

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [InrWalletController, InrWalletPaymentWebhookController, InrWalletPackageAdminController, ConsultationInrRateAdminController, CoinWalletController, PaymentWebhookController, CoinPackageAdminController, ConsultationCoinRateAdminController, ConsultationBookingController, CustomerConsultationSessionController, PanditConsultationSessionController, CustomerConsultationNotificationController, PanditConsultationNotificationController, JyotishiConsultationNotificationController, CustomerConsultationChatController, PanditConsultationChatController, CustomerConsultationMediaController, PanditConsultationMediaController, OneHundredMsWebhookController, AdminPanditFinanceController, PanditOwnFinanceController, AdminProfessionalFinanceController],
  providers: [InrWalletService, InrWalletCheckoutService, InrWalletPackageAdminService, ConsultationInrRateAdminService, CoinWalletService, CoinPurchaseService, CoinCheckoutService, CoinPackageAdminService, ConsultationCoinRateAdminService, ConsultationBookingService, BookingProviderIdentityService, ConsultationSessionService, ConsultationBillingWorker, ConsultationNotificationService, ConsultationChatService, OneHundredMsProviderService, OneHundredMsWebhookService, ConsultationTransportEnforcementWorker, PanditFinanceService, ProfessionalFinanceReadService, ProfessionalSettlementService, CustomerAuthGuard, PanditAuthGuard, JyotishiAuthGuard, AdminAuthGuard, AdminPermissionGuard],
  exports: [InrWalletService, InrWalletCheckoutService, CoinWalletService, CoinPurchaseService, CoinCheckoutService, BookingProviderIdentityService],
})
export class CoinWalletModule {}
