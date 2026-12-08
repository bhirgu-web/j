import { Module } from "@nestjs/common";
import { PanditReviewController } from "./pandit-review.controller";
import { PanditReviewService } from "./pandit-review.service";

@Module({
  controllers: [PanditReviewController],
  providers: [PanditReviewService],
})
export class PanditReviewModule {}
