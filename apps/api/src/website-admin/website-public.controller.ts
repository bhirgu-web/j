import { Controller, Get } from "@nestjs/common";
import { WebsiteAdminService } from "./website-admin.service";

@Controller("website")
export class WebsitePublicController {
  constructor(private readonly website: WebsiteAdminService) {}
  @Get("theme") getTheme() { return this.website.getActiveTheme(); }
  @Get("features") getFeatures() { return this.website.getPublicFeatures(); }
}
