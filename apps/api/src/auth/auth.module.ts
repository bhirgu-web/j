import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { AdminMfaController } from "./admin-mfa.controller";
import { AdminMfaService } from "./admin-mfa.service";
import { EmailVerificationService } from "./email-verification.service";
import { RolesGuard } from "./roles.guard";

@Module({
  controllers: [AuthController, AdminMfaController],
  providers: [AuthService, AuthGuard, RolesGuard, AdminMfaService, EmailVerificationService],
  exports: [AuthService, AuthGuard, RolesGuard, AdminMfaService, EmailVerificationService],
})
export class AuthModule {}
