import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { JyotishiController,AdminJyotishisController } from "./jyotishi.controller";
import { JyotishiService } from "./jyotishi.service";
@Module({imports:[AuthModule],controllers:[JyotishiController,AdminJyotishisController],providers:[JyotishiService,AdminPermissionGuard]})
export class JyotishiModule {}