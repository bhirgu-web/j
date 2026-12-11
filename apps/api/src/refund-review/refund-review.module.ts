import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { ExceptionalRefundReviewController } from "./exceptional-refund-review.controller";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";
import { ExceptionalRefundExecutionService } from "./exceptional-refund-execution.service";
import { CustomerExceptionalRefundReviewController } from "./customer-exceptional-refund-review.controller";
import { RefundProviderWebhookController } from "./refund-provider-webhook.controller";

@Module({
  imports: [AuthModule],
  controllers: [ExceptionalRefundReviewController, CustomerExceptionalRefundReviewController, RefundProviderWebhookController],
  providers: [ExceptionalRefundReviewService, ExceptionalRefundExecutionService, CustomerAuthGuard],
})
export class ExceptionalRefundReviewModule {}
