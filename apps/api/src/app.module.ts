import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";
import { PanditReviewModule } from "./pandit-review/pandit-review.module";
import { PanditApplicationModule } from "./pandit-application/pandit-application.module";

@Module({
  imports: [DatabaseModule, AuthModule, PanditReviewModule, PanditApplicationModule],
  controllers: [HealthController],
})
export class AppModule {}
