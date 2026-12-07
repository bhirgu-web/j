import { Body, Controller, Get, Param, Patch, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { ConsultationInrRateAdminService } from "./consultation-inr-rate-admin.service";

@Controller("admin/consultation-inr-rates")
@UseGuards(AdminAuthGuard,AdminPermissionGuard)
@SetMetadata(ADMIN_PERMISSION_KEY,"wallet:manage")
export class ConsultationInrRateAdminController {
  constructor(private readonly rates:ConsultationInrRateAdminService){}
  @Get() list(){return this.rates.list();}
  @Get("options") options(){return this.rates.listOptions();}
  @Post() create(@Req() req:{adminUser:{id:string}},@Body() body:Record<string,unknown>){
    return this.rates.create(req.adminUser.id,body);
  }
  @Patch(":id") update(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Body() body:Record<string,unknown>){
    return this.rates.update(req.adminUser.id,id,body);
  }
}
