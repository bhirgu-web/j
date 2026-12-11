import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { AdminMfaController } from "./admin-mfa.controller";
import { AdminMfaService } from "./admin-mfa.service";
import { RolesGuard } from "./roles.guard";
import { AdminMfaRecoveryController } from "./admin-mfa-recovery.controller";
import { AdminMfaRecoveryService } from "./admin-mfa-recovery.service";

@Module({
  controllers: [AuthController, AdminMfaController, AdminMfaRecoveryController],
  providers: [AuthService, AuthGuard, RolesGuard, AdminMfaService, AdminMfaRecoveryService],
  exports: [AuthService, AuthGuard, RolesGuard, AdminMfaService, AdminMfaRecoveryService],
})
export class AuthModule {}
