import { Module } from "@nestjs/common";
import { AuthSessionGuard } from "./auth/auth-session.guard";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController],
  providers: [AuthSessionGuard],
  exports: [AuthSessionGuard],
})
export class AppModule {}
