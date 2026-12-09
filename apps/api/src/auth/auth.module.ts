import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { SuperAdminAuthController } from "./super-admin-auth.controller";
import { PanditAuthController } from "./pandit-auth.controller";
import { JyotishiAuthController } from "./jyotishi-auth.controller";
import { AuthService } from "./auth.service";
import { PanditOtpService } from "./pandit-otp.service";
import { AdminAuthGuard } from "./admin-auth.guard";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";
import { PanditAuthGuard } from "./pandit-auth.guard";
import { JyotishiAuthGuard } from "./jyotishi-auth.guard";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { ProfessionalPermissionGuard } from "./professional-permission.guard";
import { SuperAdminGuard } from "./super-admin.guard";
@Module({controllers:[AuthController,SuperAdminAuthController,PanditAuthController,JyotishiAuthController],providers:[AuthService,PanditOtpService,AdminAuthGuard,SuperAdminAuthGuard,PanditAuthGuard,JyotishiAuthGuard,CustomerAuthGuard,ProfessionalPermissionGuard,SuperAdminGuard],exports:[AuthService,AdminAuthGuard,SuperAdminAuthGuard,PanditAuthGuard,JyotishiAuthGuard,CustomerAuthGuard,ProfessionalPermissionGuard,SuperAdminGuard]})
export class AuthModule {}
