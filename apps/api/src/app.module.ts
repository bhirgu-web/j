import { Module } from "@nestjs/common";
import { AuthSessionGuard } from "./auth/auth-session.guard";
import { AuthSessionService } from "./auth/auth-session.service";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController],
  providers: [AuthSessionGuard, AuthSessionService],
  exports: [AuthSessionGuard, AuthSessionService],
})
export class AppModule {}
