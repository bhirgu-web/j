import { Module } from "@nestjs/common";
import { AuthSessionGuard } from "./auth/auth-session.guard";
import { AuthSessionService } from "./auth/auth-session.service";
import { OtpChallengeService, UnconfiguredOtpDelivery } from "./auth/otp-challenge.service";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [HealthController],
  providers: [AuthSessionGuard, AuthSessionService, OtpChallengeService, UnconfiguredOtpDelivery],
  exports: [AuthSessionGuard, AuthSessionService, OtpChallengeService],
})
export class AppModule {}
