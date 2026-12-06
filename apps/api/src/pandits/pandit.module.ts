import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { PanditController,AdminPanditsController } from "./pandit.controller";
import { PanditService } from "./pandit.service";
import { ClamAvScanner } from "./document-scanner";
import { PanditDocumentService } from "./pandit-document.service";
import { CloudflareR2StorageAdapter } from "./document-storage";
@Module({imports:[AuthModule],controllers:[PanditController,AdminPanditsController],providers:[PanditService,AdminPermissionGuard,ClamAvScanner,PanditDocumentService,{provide:"PRIVATE_OBJECT_STORAGE",useFactory:()=>new CloudflareR2StorageAdapter()}]})
export class PanditModule {}
