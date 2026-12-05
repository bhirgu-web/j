import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";
import { AuthModule } from "./auth/auth.module";
import { WebsiteAdminModule } from "./website-admin/website-admin.module";
import { PanditModule } from "./pandits/pandit.module";

@Module({
  imports: [DatabaseModule, AuthModule, WebsiteAdminModule, PanditModule],
  controllers: [HealthController],
})
export class AppModule {}
