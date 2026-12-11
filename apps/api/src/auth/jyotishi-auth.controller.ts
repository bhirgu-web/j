import { Body,Controller,Get,Post,Req,UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { JyotishiAuthGuard } from "./jyotishi-auth.guard";

@Controller("jyotishi/auth")
export class JyotishiAuthController {
  constructor(private readonly auth:AuthService) {}
  @Post("login") login(@Body() body:{username?:unknown;password?:unknown}) {
    return this.auth.login(body.username,body.password,"jyotishi");
  }
  @UseGuards(JyotishiAuthGuard) @Get("me") me(@Req() request:{jyotishiUser:unknown}) { return request.jyotishiUser; }
  @UseGuards(JyotishiAuthGuard) @Post("logout") logout(@Req() request:{headers:{authorization:string}}) {
    return this.auth.logout(request.headers.authorization.slice(7));
  }
  @UseGuards(JyotishiAuthGuard) @Post("change-password")
  changePassword(@Req() request:{jyotishiUser:{id:string}},@Body() body:{currentPassword?:unknown;newPassword?:unknown}) {
    return this.auth.changePassword(request.jyotishiUser.id,body.currentPassword,body.newPassword);
  }
}
