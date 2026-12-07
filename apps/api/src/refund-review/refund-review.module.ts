import { Module } from "@nestjs/common";
import { ExceptionalRefundReviewController } from "./exceptional-refund-review.controller";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";
import { CustomerExceptionalRefundReviewController } from "./customer-exceptional-refund-review.controller";

@Module({
  controllers: [ExceptionalRefundReviewController, CustomerExceptionalRefundReviewController],
  providers: [ExceptionalRefundReviewService],
})
export class ExceptionalRefundReviewModule {}
