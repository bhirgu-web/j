import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { SuperAdminAuthController } from "./super-admin-auth.controller";
import { PanditAuthController } from "./pandit-auth.controller";
import { AuthService } from "./auth.service";
import { AdminAuthGuard } from "./admin-auth.guard";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";
import { PanditAuthGuard } from "./pandit-auth.guard";
import { SuperAdminGuard } from "./super-admin.guard";
@Module({controllers:[AuthController,SuperAdminAuthController,PanditAuthController],providers:[AuthService,AdminAuthGuard,SuperAdminAuthGuard,PanditAuthGuard,SuperAdminGuard],exports:[AuthService,AdminAuthGuard,SuperAdminAuthGuard,PanditAuthGuard,SuperAdminGuard]})
export class AuthModule {}
