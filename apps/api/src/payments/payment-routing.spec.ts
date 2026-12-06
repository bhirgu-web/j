import { strict as assert } from "node:assert";
import { test } from "node:test";
import { decidePaymentGatewayRoute } from "./payment-routing";

test("Cashfree remains primary while it is not confirmed down", () => {
  for (const health of ["healthy", "degraded", "unknown"] as const) {
    assert.deepEqual(
      decidePaymentGatewayRoute({ primaryHealth: health, backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true }),
      { action: "use_gateway", provider: "cashfree", reason: "primary_healthy" },
    );
  }
});

test("Razorpay is selected automatically only when Cashfree is down and Razorpay is healthy", () => {
  assert.deepEqual(
    decidePaymentGatewayRoute({ primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true }),
    { action: "use_gateway", provider: "razorpay", reason: "primary_down_failover" },
  );
});

test("a known provider outage failure may fail over to Razorpay", () => {
  assert.deepEqual(
    decidePaymentGatewayRoute({
      primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true,
      priorAttemptStatus: "failed", priorAttemptProvider: "cashfree", priorFailureKind: "provider_unavailable",
    }),
    { action: "use_gateway", provider: "razorpay", reason: "confirmed_provider_failure_failover" },
  );
});

test("pending, authorized or unknown attempt must be reconciled before any Razorpay attempt", () => {
  for (const status of ["pending", "authorized", "unknown"] as const) {
    assert.deepEqual(
      decidePaymentGatewayRoute({
        primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true,
        priorAttemptStatus: status, priorAttemptProvider: "cashfree",
      }),
      { action: "reconcile", provider: "cashfree", reason: "prior_attempt_unresolved" },
    );
  }
});

test("successful prior attempt is never charged again", () => {
  assert.deepEqual(
    decidePaymentGatewayRoute({
      primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true,
      priorAttemptStatus: "succeeded", priorAttemptProvider: "cashfree",
    }),
    { action: "already_paid", provider: "cashfree", reason: "prior_attempt_succeeded" },
  );
});

test("customer payment decline does not trigger gateway failover", () => {
  assert.deepEqual(
    decidePaymentGatewayRoute({
      primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: true,
      priorAttemptStatus: "failed", priorAttemptProvider: "cashfree", priorFailureKind: "customer_declined",
    }),
    { action: "do_not_retry", provider: "cashfree", reason: "customer_declined" },
  );
});

test("both gateways unavailable or backup health uncertain fails closed", () => {
  for (const backupHealth of ["down", "degraded", "unknown"] as const) {
    assert.deepEqual(
      decidePaymentGatewayRoute({ primaryHealth: "down", backupHealth, backupEnabled: true, automaticFailoverEnabled: true }),
      { action: "unavailable", reason: "both_gateways_unavailable" },
    );
  }
});

test("disabled backup and disabled failover each fail closed", () => {
  assert.deepEqual(
    decidePaymentGatewayRoute({ primaryHealth: "down", backupHealth: "healthy", backupEnabled: false, automaticFailoverEnabled: true }),
    { action: "unavailable", reason: "backup_disabled" },
  );
  assert.deepEqual(
    decidePaymentGatewayRoute({ primaryHealth: "down", backupHealth: "healthy", backupEnabled: true, automaticFailoverEnabled: false }),
    { action: "unavailable", reason: "failover_disabled" },
  );
});
