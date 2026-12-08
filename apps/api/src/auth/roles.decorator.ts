import { SetMetadata } from "@nestjs/common";

export const REQUIRED_ROLES_KEY = "kpf:required-roles";

/** A route is accessible when the authenticated user has at least one listed role. */
export const Roles = (...roles: string[]) => SetMetadata(REQUIRED_ROLES_KEY, roles);
