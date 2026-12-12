import { runSuperAdminBootstrap } from "./bootstrap-super-admin.core";

runSuperAdminBootstrap({ env: process.env }).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown bootstrap failure.";
  process.stderr.write(`Super Admin bootstrap failed: ${message}\n`);
  process.exitCode = 1;
});
