import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";
import { PanditReviewModule } from "./pandit-review/pandit-review.module";

@Module({
  imports: [DatabaseModule, AuthModule, PanditReviewModule],
  controllers: [HealthController],
})
export class AppModule {}
