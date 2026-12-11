import { Module } from "@nestjs/common";
import { CustomerAuthController } from "./customer-auth.controller";
import { CustomerOtpService } from "./customer-otp.service";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { AuthModule } from "./auth.module";
import { DatabaseModule } from "../database/database.module";
@Module({ imports: [AuthModule, DatabaseModule], controllers: [CustomerAuthController], providers: [CustomerOtpService, CustomerAuthGuard] })
export class CustomerAuthModule {}
