import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { randomUUID } from "node:crypto";
import { AuthService } from "../auth/auth.service";
import { KnowledgeAuditService } from "./knowledge-audit.service";
import { AstrologyRole, KnowledgeAction, authorizeKnowledgeAction } from "./knowledge-access.policy";
import { KNOWLEDGE_ACTION_KEY } from "./require-knowledge-action.decorator";

/**
 * Server-side gate for explicitly annotated knowledge routes.
 * Resource ownership/consent checks remain mandatory in the route service for
 * customer-specific records; this guard never treats catalogue access as consent.
 */
@Injectable()
export class KnowledgeAuthorizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly audit: KnowledgeAuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const action = this.reflector.getAllAndOverride<KnowledgeAction>(
      KNOWLEDGE_ACTION_KEY, [context.getHandler(), context.getClass()],
    );
    if (!action) throw new ForbiddenException("Knowledge action metadata is required.");

    const request = context.switchToHttp().getRequest();
    const header = request.headers?.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) {
      throw new UnauthorizedException("Bearer session token required.");
    }
    const user = await this.auth.authenticate(header.slice(7));
    const audience = user.session_audience;
    let role: AstrologyRole;
    if (audience === "customer" && user.roles.length === 1 && user.roles[0] === "customer") role = "customer";
    else if (audience === "pandit" && user.roles.length === 1 && user.roles[0] === "pandit") role = "pandit";
    else if (audience === "jyotishi" && user.roles.length === 1 && user.roles[0] === "jyotishi") role = "jyotishi";
    else if (audience === "admin" && !user.roles.includes("super_admin") && user.roles.some((r: string) => ["admin", "support", "finance", "reviewer"].includes(r))) role = "admin";
    else if (audience === "super_admin" && user.roles.length === 1 && user.roles[0] === "super_admin") role = "super_admin";
    else throw new ForbiddenException("This session is not authorized for the knowledge catalogue.");

    if (user.must_change_password) throw new ForbiddenException("Change your temporary password before continuing.");
    const route = `${request.baseUrl ?? ""}${request.route?.path ?? ""}`;
    // Keep audit target classification server-derived; never trust request payload fields.
    const targetType: "catalogue" | "source" | "profile" | "rule" | "audit" = action === "catalogue:view" ? "catalogue"
      : action === "audit:view" ? "audit"
      : action.startsWith("source:") ? "source"
      : action === "profile:configure" ? "profile" : "rule";
    const rawTargetId = request.params?.id ?? route;
    const targetId = String(rawTargetId || route || "knowledge-catalogue").slice(0, 500);
    const suppliedCorrelationId = request.headers["x-correlation-id"];
    const correlationId = (typeof suppliedCorrelationId === "string" && suppliedCorrelationId.trim()
      ? suppliedCorrelationId.trim() : randomUUID()).slice(0, 200);
    const eventBase = {
      eventId: randomUUID(),
      occurredAtUtc: new Date().toISOString(),
      actorId: user.id,
      actorRole: role,
      action,
      targetType,
      targetId,
      correlationId,
    };

    try {
      authorizeKnowledgeAction(role, action);
    } catch {
      await this.audit.append({ ...eventBase, outcome: "denied", reason: "Role policy denied this action." });
      throw new ForbiddenException("You do not have permission for this knowledge action.");
    }

    // "allowed" records the authorization decision before handler execution, not business completion.
    await this.audit.append({ ...eventBase, outcome: "allowed", reason: "Role policy allowed this action." });
    request.knowledgeActor = { id: user.id, role };
    return true;
  }
}
