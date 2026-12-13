import { BadRequestException, Body, Controller, Get, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { AstrologyRole } from "./knowledge-access.policy";
import { KnowledgeAuthorizationGuard } from "./knowledge-authorization.guard";
import { RequireKnowledgeAction } from "./require-knowledge-action.decorator";
import { PanchangObservanceCatalogueService } from "./panchang-observance-catalogue.service";
import { PanchangObservanceEntry } from "./panchang-observance.registry";

interface KnowledgeRequest {
  knowledgeActor?: { id: string; role: AstrologyRole };
}
interface SourceReferencesBody { sourceReferenceIds: string[]; }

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
  create(@Body() entry: PanchangObservanceEntry, @Req() request: KnowledgeRequest) {
    const actorId = request.knowledgeActor?.id;
    if (!actorId) throw new BadRequestException("Authenticated knowledge actor is required.");
    return this.catalogue.create(entry, actorId);
  }

  @Post(":observanceId/:version/review")
  @RequireKnowledgeAction("rule:review")
  review(
    @Param("observanceId") observanceId: string,
    @Param("version") version: string,
    @Body() body: SourceReferencesBody,
    @Req() request: KnowledgeRequest,
  ) {
    const actor = request.knowledgeActor;
    if (!actor) throw new BadRequestException("Authenticated knowledge actor is required.");
    return this.catalogue.review(observanceId, version, actor, body?.sourceReferenceIds);
  }

  @Post(":observanceId/:version/approve")
  @RequireKnowledgeAction("rule:approve")
  approve(
    @Param("observanceId") observanceId: string,
    @Param("version") version: string,
    @Body() body: SourceReferencesBody,
    @Req() request: KnowledgeRequest,
  ) {
    const actor = request.knowledgeActor;
    if (!actor) throw new BadRequestException("Authenticated knowledge actor is required.");
    return this.catalogue.approve(observanceId, version, actor, body?.sourceReferenceIds);
  }
}
