import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PanditReviewController } from "./pandit-review.controller";
import { PanditReviewService } from "./pandit-review.service";

@Module({
  imports: [AuthModule],
  controllers: [PanditReviewController],
  providers: [PanditReviewService],
})
export class PanditReviewModule {}
