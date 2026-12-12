import { Controller, Get, Req, UseGuards, ForbiddenException } from "@nestjs/common";
import { ProfessionalPortalAuthGuard } from "../auth/professional-portal-auth.guard";
import { CustomerConsentService } from "./customer-consent.service";

@Controller(["pandit/astrology/practitioner/assigned-customers", "jyotishi/astrology/practitioner/assigned-customers"])
@UseGuards(ProfessionalPortalAuthGuard)
export class PractitionerAssignedCustomersController {
  constructor(private readonly consents: CustomerConsentService) {}

  @Get()
  list(@Req() request: {
    panditUser?: { id: string };
    jyotishiUser?: { id: string };
  }) {
    if (request.panditUser) {
      return this.consents.listAssignedCustomersForPractitioner({
        actor: { id: request.panditUser.id, role: "pandit" },
        practitionerRole: "pandit",
      });
    }
    if (request.jyotishiUser) {
      return this.consents.listAssignedCustomersForPractitioner({
        actor: { id: request.jyotishiUser.id, role: "jyotishi" },
        practitionerRole: "jyotishi",
      });
    }
    // Admin sessions intentionally receive no practitioner customer list.
    throw new ForbiddenException("Practitioner session required.");
  }
}
