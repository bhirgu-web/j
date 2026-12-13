import { BadRequestException, Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { KnowledgeAuthorizationGuard } from "./knowledge-authorization.guard";
import { RequireKnowledgeAction } from "./require-knowledge-action.decorator";
import { PanchangObservanceCatalogueService } from "./panchang-observance-catalogue.service";
import { PanchangObservanceEntry } from "./panchang-observance.registry";

@Controller("astrology/panchang-observances")
@UseGuards(KnowledgeAuthorizationGuard)
export class PanchangObservanceCatalogueController {
  constructor(private readonly catalogue: PanchangObservanceCatalogueService) {}

  @Get()
  @RequireKnowledgeAction("catalogue:view")
  list(@Query("profileKind") profileKind?: string, @Query("regionCode") regionCode?: string) {
    return this.catalogue.list({ profileKind, regionCode });
  }

  @Get(":observanceId/:version")
  @RequireKnowledgeAction("rule:view")
  get(@Param("observanceId") observanceId: string, @Param("version") version: string) {
    if (!observanceId?.trim() || !version?.trim()) throw new BadRequestException("Observance ID and version are required.");
    return this.catalogue.get(observanceId, version);
  }

  @Post()
  @RequireKnowledgeAction("rule:create")
  create(
    @Body() entry: PanchangObservanceEntry,
    @Req() request: { knowledgeActor?: { id: string } },
  ) {
    const actorId = request.knowledgeActor?.id;
    if (!actorId) throw new BadRequestException("Authenticated knowledge actor is required.");
    return this.catalogue.create(entry, actorId);
  }
}
