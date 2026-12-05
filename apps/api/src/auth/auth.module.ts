import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { AdminAuthGuard } from "./admin-auth.guard";
import { SuperAdminGuard } from "./super-admin.guard";
@Module({ controllers:[AuthController], providers:[AuthService,AdminAuthGuard,SuperAdminGuard], exports:[AuthService,AdminAuthGuard,SuperAdminGuard] })
export class AuthModule {}
