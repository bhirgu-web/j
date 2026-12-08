import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthGuard } from "../auth/auth.guard";
import type { PublicUser } from "../auth/auth.service";
import { PanditApplicationService } from "./pandit-application.service";

type AuthenticatedRequest = Request & { user?: PublicUser };

@Controller("pandit/applications")
@UseGuards(AuthGuard)
export class PanditApplicationController {
  constructor(private readonly applications: PanditApplicationService) {}

  @Post()
  async apply(
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    const publicName = typeof body.publicName === "string" ? body.publicName.trim() : "";
    if (publicName.length < 2 || publicName.length > 120) {
      throw new BadRequestException("Public name must be between 2 and 120 characters.");
    }

    let bio: string | undefined;
    if (body.bio !== undefined && body.bio !== null) {
      if (typeof body.bio !== "string" || body.bio.trim().length > 2000) {
        throw new BadRequestException("Bio must be a string of at most 2000 characters.");
      }
      bio = body.bio.trim() || undefined;
    }

    let experienceYears: number | undefined;
    if (body.experienceYears !== undefined && body.experienceYears !== null) {
      if (
        typeof body.experienceYears !== "number" ||
        !Number.isInteger(body.experienceYears) ||
        body.experienceYears < 0 ||
        body.experienceYears > 80
      ) {
        throw new BadRequestException("Experience years must be a whole number from 0 to 80.");
      }
      experienceYears = body.experienceYears;
    }

    if (!request.user) throw new BadRequestException("Authenticated account is required.");
    return this.applications.apply(request.user.id, { publicName, bio, experienceYears });
  }
}
