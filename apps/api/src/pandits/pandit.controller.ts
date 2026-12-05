import { Body,Controller,Get,Param,Patch,Post,Put,Query,Req,UseGuards,SetMetadata } from "@nestjs/common";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard,ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { PanditService } from "./pandit.service";

@Controller("pandit")
@UseGuards(PanditAuthGuard)
export class PanditController {
 constructor(private readonly pandits:PanditService){}
 @Get("application") getMine(@Req() req:{panditUser:{id:string}}){return this.pandits.getMyApplication(req.panditUser.id);}
 @Post("application") submit(@Req() req:{panditUser:{id:string}},@Body() body:Record<string,unknown>){return this.pandits.submitApplication(req.panditUser.id,body);}
 @Get("availability") getAvailability(@Req() req:{panditUser:{id:string}}){return this.pandits.getMyAvailability(req.panditUser.id);}
 @Put("availability") saveAvailability(@Req() req:{panditUser:{id:string}},@Body() body:{items?:unknown}){return this.pandits.replaceMyAvailability(req.panditUser.id,body.items);}
}

@Controller("admin/pandits")
@UseGuards(AdminAuthGuard,AdminPermissionGuard)
export class AdminPanditsController {
 constructor(private readonly pandits:PanditService){}
 @Get()
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 list(@Query("status") status?:string){return this.pandits.listApplications(status);}
 @Get(":id")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 get(@Param("id") id:string){return this.pandits.getApplication(id);}
 @Patch(":id/verification")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 transition(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Body() body:{status?:unknown;reason?:unknown}){return this.pandits.transition(req.adminUser.id,id,body);}
 @Patch(":id/documents/:documentId/review")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 reviewDocument(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Param("documentId") documentId:string,@Body() body:{status?:unknown;reason?:unknown}){return this.pandits.reviewDocument(req.adminUser.id,id,documentId,body);}
}
