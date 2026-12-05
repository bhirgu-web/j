import { Body,Controller,Get,Post,Req,UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { PanditAuthGuard } from "./pandit-auth.guard";
@Controller("pandit/auth")
export class PanditAuthController {
  constructor(private readonly auth:AuthService) {}
  @Post("login") login(@Body() body:{username?:unknown;password?:unknown}) { return this.auth.login(body.username,body.password,"pandit"); }
  @UseGuards(PanditAuthGuard) @Get("me") me(@Req() request:{panditUser:unknown}) { return request.panditUser; }
  @UseGuards(PanditAuthGuard) @Post("logout") logout(@Req() request:{headers:{authorization:string}}) { return this.auth.logout(request.headers.authorization.slice(7)); }
  @UseGuards(PanditAuthGuard) @Post("change-password")
  changePassword(@Req() request:{panditUser:{id:string}},@Body() body:{currentPassword?:unknown;newPassword?:unknown}) { return this.auth.changePassword(request.panditUser.id,body.currentPassword,body.newPassword); }
}
