import { Body,Controller,Get,Param,Patch,Post,Put,Query,Req,SetMetadata,UseGuards } from "@nestjs/common";
import { JyotishiAuthGuard } from "../auth/jyotishi-auth.guard";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard,ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { JyotishiService } from "./jyotishi.service";
@Controller("jyotishi") @UseGuards(JyotishiAuthGuard)
export class JyotishiController{
 constructor(private readonly service:JyotishiService){}
 @Get("profile") mine(@Req() r:{jyotishiUser:{id:string}}){return this.service.getMine(r.jyotishiUser.id);}
 @Post("application") submit(@Req() r:{jyotishiUser:{id:string}},@Body() b:Record<string,unknown>){return this.service.submitApplication(r.jyotishiUser.id,b);}
 @Get("availability") availability(@Req() r:{jyotishiUser:{id:string}}){return this.service.getMyAvailability(r.jyotishiUser.id);}
 @Put("availability") saveAvailability(@Req() r:{jyotishiUser:{id:string}},@Body() b:{items?:unknown}){return this.service.replaceMyAvailability(r.jyotishiUser.id,b.items);}
 @Get("services") services(@Req() r:{jyotishiUser:{id:string}}){return this.service.listMyServices(r.jyotishiUser.id);}
 @Put("services") saveServices(@Req() r:{jyotishiUser:{id:string}},@Body() b:{serviceIds?:unknown}){return this.service.replaceMyServices(r.jyotishiUser.id,b.serviceIds);}
}
@Controller("admin/jyotishis") @UseGuards(AdminAuthGuard,AdminPermissionGuard)
export class AdminJyotishisController{
 constructor(private readonly service:JyotishiService){}
 @Get() @SetMetadata(ADMIN_PERMISSION_KEY,"jyotishis:manage") list(@Query("status") s?:string){return this.service.listApplications(s);}
 @Get(":id") @SetMetadata(ADMIN_PERMISSION_KEY,"jyotishis:manage") get(@Param("id") id:string){return this.service.getApplication(id);}
 @Patch(":id/verification") @SetMetadata(ADMIN_PERMISSION_KEY,"jyotishis:manage") transition(@Req() r:{adminUser:{id:string}},@Param("id") id:string,@Body() b:{status?:unknown;reason?:unknown}){return this.service.transition(r.adminUser.id,id,b);}
 @Get(":id/availability") @SetMetadata(ADMIN_PERMISSION_KEY,"jyotishis:manage") availability(@Req() r:{adminUser:{id:string}},@Param("id") id:string){return this.service.getAdminAvailability(r.adminUser.id,id);}
 @Get(":id/services") @SetMetadata(ADMIN_PERMISSION_KEY,"jyotishi_services:manage") services(@Req() r:{adminUser:{id:string}},@Param("id") id:string){return this.service.getAdminServices(r.adminUser.id,id);}
}