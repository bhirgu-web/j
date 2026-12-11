import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { InrWalletPackageAdminService } from "./inr-wallet-package-admin.service";

test("INR recharge package rejects rupee decimals where integer paise are required", async () => {
  const database = { query: async () => { throw new Error("database should not be called"); } } as unknown as DatabaseService;
  const service = new InrWalletPackageAdminService(database);
  await assert.rejects(
    service.createPackage("admin-1", {
      code: "test-pack", displayName: "Test Pack", amountPaise: 10.5,
    }),
    /positive integer number of paise/,
  );
});

test("INR recharge package rejects zero or unsafe paise amounts", async () => {
  const database = { query: async () => { throw new Error("database should not be called"); } } as unknown as DatabaseService;
  const service = new InrWalletPackageAdminService(database);
  for (const amountPaise of [0, -100, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(
      service.createPackage("admin-1", {
        code: "test-pack", displayName: "Test Pack", amountPaise,
      }),
    );
  }
});

test("INR recharge package requires explicit boolean activation", async () => {
  const database = { query: async () => { throw new Error("database should not be called"); } } as unknown as DatabaseService;
  const service = new InrWalletPackageAdminService(database);
  await assert.rejects(
    service.createPackage("admin-1", {
      code: "test-pack", displayName: "Test Pack", amountPaise: 10000, isActive: "true",
    }),
    /isActive must be a boolean/,
  );
});
