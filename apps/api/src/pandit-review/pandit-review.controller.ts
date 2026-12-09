import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import type { PublicUser } from "../auth/auth.service";
import { PanditReviewService } from "./pandit-review.service";
import { isTrustedAuthOrigin } from "../auth/auth-origin";

type AuthenticatedRequest = Request & { user?: PublicUser };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller("admin/pandits")
@UseGuards(AuthGuard, RolesGuard)
@Roles("reviewer", "admin", "super_admin")
export class PanditReviewController {
  constructor(private readonly reviews: PanditReviewService) {}

  private assertTrustedOrigin(request: Request) {
    const configured = (process.env.WEB_ORIGIN ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!isTrustedAuthOrigin(request.headers.origin, configured, process.env.NODE_ENV)) {
      throw new BadRequestException("Request origin is not allowed.");
    }
  }

  private reviewerId(request: AuthenticatedRequest): string {
    if (!request.user) throw new NotFoundException("Authenticated reviewer not found.");
    return request.user.id;
  }

  private validateProfileId(profileId: string) {
    if (!UUID_PATTERN.test(profileId)) {
      throw new BadRequestException("A valid Pandit profile ID is required.");
    }
  }

  @Get("pending")
  listPending() {
    return this.reviews.listPending();
  }

  @Post(":profileId/approve")
  @Roles("admin", "super_admin")
  async approve(
    @Param("profileId") profileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    this.validateProfileId(profileId);
    return this.reviews.approve(profileId, this.reviewerId(request));
  }

  @Post(":profileId/reject")
  async reject(
    @Param("profileId") profileId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    this.validateProfileId(profileId);
    if (typeof body.reason !== "string") {
      throw new BadRequestException("A rejection reason is required.");
    }
    const reason = body.reason.trim();
    if (reason.length < 20 || reason.length > 1000) {
      throw new BadRequestException("Rejection reason must be between 20 and 1000 characters.");
    }
    return this.reviews.reject(profileId, this.reviewerId(request), reason);
  }
}
