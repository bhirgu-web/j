export type Gateway = "cashfree" | "razorpay";
export type GatewayHealth = "healthy" | "degraded" | "down" | "unknown";
export type PriorAttemptStatus = "none" | "pending" | "authorized" | "unknown" | "succeeded" | "failed";
export type FailureKind = "provider_unavailable" | "customer_declined" | "validation" | "other" | null;

export type GatewayRouteDecision =
  | { action: "use_gateway"; provider: Gateway; reason: "primary_healthy" | "primary_down_failover" | "confirmed_provider_failure_failover" }
  | { action: "reconcile"; provider: Gateway; reason: "prior_attempt_unresolved" }
  | { action: "already_paid"; provider: Gateway; reason: "prior_attempt_succeeded" }
  | { action: "do_not_retry"; provider: Gateway; reason: "customer_declined" | "non_retryable_failure" }
  | { action: "unavailable"; reason: "both_gateways_unavailable" | "backup_disabled" | "failover_disabled" };

export interface GatewayRouteInput {
  primaryHealth: GatewayHealth;
  backupHealth: GatewayHealth;
  backupEnabled: boolean;
  automaticFailoverEnabled: boolean;
  priorAttemptStatus?: PriorAttemptStatus;
  priorAttemptProvider?: Gateway;
  priorFailureKind?: FailureKind;
}

/**
 * Routes only on provider availability. It never fails over for a customer's
 * declined payment and never starts a second attempt while the first is ambiguous.
 */
export function decidePaymentGatewayRoute(input: GatewayRouteInput): GatewayRouteDecision {
  const priorStatus = input.priorAttemptStatus ?? "none";
  const priorProvider = input.priorAttemptProvider ?? "cashfree";

  if (priorStatus === "succeeded") {
    return { action: "already_paid", provider: priorProvider, reason: "prior_attempt_succeeded" };
  }
  if (priorStatus === "pending" || priorStatus === "authorized" || priorStatus === "unknown") {
    return { action: "reconcile", provider: priorProvider, reason: "prior_attempt_unresolved" };
  }
  if (priorStatus === "failed" && input.priorFailureKind === "customer_declined") {
    return { action: "do_not_retry", provider: priorProvider, reason: "customer_declined" };
  }
  if (priorStatus === "failed" && input.priorFailureKind !== "provider_unavailable") {
    return { action: "do_not_retry", provider: priorProvider, reason: "non_retryable_failure" };
  }

  if (input.primaryHealth !== "down") {
    return { action: "use_gateway", provider: "cashfree", reason: "primary_healthy" };
  }
  if (!input.automaticFailoverEnabled) {
    return { action: "unavailable", reason: "failover_disabled" };
  }
  if (!input.backupEnabled) {
    return { action: "unavailable", reason: "backup_disabled" };
  }
  if (input.backupHealth !== "healthy") {
    return { action: "unavailable", reason: "both_gateways_unavailable" };
  }

  return {
    action: "use_gateway",
    provider: "razorpay",
    reason: priorStatus === "failed" ? "confirmed_provider_failure_failover" : "primary_down_failover",
  };
}
