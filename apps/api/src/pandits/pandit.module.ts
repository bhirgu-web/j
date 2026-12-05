import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { PanditController,AdminPanditsController } from "./pandit.controller";
import { PanditService } from "./pandit.service";
@Module({imports:[AuthModule],controllers:[PanditController,AdminPanditsController],providers:[PanditService,AdminPermissionGuard]})
export class PanditModule {}
