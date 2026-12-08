import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PanditApplicationController } from "./pandit-application.controller";
import { PanditApplicationService } from "./pandit-application.service";

@Module({
  imports: [AuthModule],
  controllers: [PanditApplicationController],
  providers: [PanditApplicationService],
})
export class PanditApplicationModule {}
