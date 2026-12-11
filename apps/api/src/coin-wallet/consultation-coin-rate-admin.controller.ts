import { Body, Controller, Get, Param, Patch, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { ConsultationCoinRateAdminService } from "./consultation-coin-rate-admin.service";

@Controller("admin/consultation-coin-rates")
@UseGuards(AdminAuthGuard,AdminPermissionGuard)
@SetMetadata(ADMIN_PERMISSION_KEY,"coins:manage")
export class ConsultationCoinRateAdminController {
 constructor(private readonly rates:ConsultationCoinRateAdminService){}
 @Get() list(){return this.rates.list();}
 @Get("options") options(){return this.rates.listOptions();}
 @Post() create(@Req() req:{adminUser:{id:string}},@Body() body:Record<string,unknown>){return this.rates.create(req.adminUser.id,body);}
 @Patch(":id") update(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Body() body:Record<string,unknown>){return this.rates.update(req.adminUser.id,id,body);}
}
