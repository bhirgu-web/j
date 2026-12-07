import { BadRequestException, Controller, Get, Param, Query } from "@nestjs/common";
import { CmsPublicService } from "./cms-public.service";

@Controller("website")
export class CmsPublicController {
  constructor(private readonly cms: CmsPublicService) {}

  @Get("pages/:slug")
  getPage(@Param("slug") slug: string, @Query("locale") locale?: string) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || (locale && !["hi","en"].includes(locale))) {
      throw new BadRequestException("Invalid page request.");
    }
    return this.cms.getPublishedPage(slug, locale ?? "hi");
  }

  @Get("menus/:key")
  getMenu(@Param("key") key: string, @Query("locale") locale?: string) {
    if (!/^[a-z][a-z0-9_-]{1,40}$/.test(key) || (locale && !["hi","en"].includes(locale))) {
      throw new BadRequestException("Invalid menu request.");
    }
    return this.cms.getPublicMenu(key, locale ?? "hi");
  }
}
