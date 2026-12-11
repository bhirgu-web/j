import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RoleManagementController } from "./role-management.controller";
import { RoleManagementService } from "./role-management.service";

@Module({
  imports: [AuthModule],
  controllers: [RoleManagementController],
  providers: [RoleManagementService],
})
export class RoleManagementModule {}
