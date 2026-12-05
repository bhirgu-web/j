import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { PanditController,AdminPanditsController } from "./pandit.controller";
import { PanditService } from "./pandit.service";
import { ClamAvScanner } from "./document-scanner";
@Module({imports:[AuthModule],controllers:[PanditController,AdminPanditsController],providers:[PanditService,AdminPermissionGuard,ClamAvScanner]})
export class PanditModule {}
