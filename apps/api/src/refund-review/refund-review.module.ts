import { Module } from "@nestjs/common";
import { ExceptionalRefundReviewController } from "./exceptional-refund-review.controller";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";

@Module({
  controllers: [ExceptionalRefundReviewController],
  providers: [ExceptionalRefundReviewService],
})
export class ExceptionalRefundReviewModule {}
