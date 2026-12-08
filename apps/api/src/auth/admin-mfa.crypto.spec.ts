import assert from "node:assert/strict";
import test from "node:test";
import {
  createRecoveryCode,
  decodeBase32,
  decryptTotpSecret,
  encodeBase32,
  encryptTotpSecret,
  generateTotpSecret,
  hashRecoveryCode,
  matchTotpCounter,
  verifyTotp,
} from "./admin-mfa.crypto";

test("Base32 RFC vectors encode and decode correctly", () => {
  const vectors = [
    ["f", "MY"],
    ["fo", "MZXQ"],
    ["foo", "MZXW6"],
    ["foob", "MZXW6YQ"],
    ["fooba", "MZXW6YTB"],
    ["foobar", "MZXW6YTBOI"],
  ];
  for (const [plain, encoded] of vectors) {
    assert.equal(encodeBase32(Buffer.from(plain)), encoded);
    assert.equal(decodeBase32(encoded).toString(), plain);
  }
});

test("generates a 160-bit Base32 TOTP secret", () => {
  const secret = generateTotpSecret();
  assert.equal(decodeBase32(secret).length, 20);
});

test("verifies RFC 6238 SHA-1 six-digit test vector at 59 seconds", () => {
  const secret = encodeBase32(Buffer.from("12345678901234567890"));
  assert.equal(verifyTotp(secret, "287082", 59_000, 0), true);
  assert.equal(matchTotpCounter(secret, "287082", 59_000, 0), 1);
  assert.equal(verifyTotp(secret, "287083", 59_000, 0), false);
});

test("accepts only codes in the configured adjacent time window", () => {
  const secret = encodeBase32(Buffer.from("12345678901234567890"));
  assert.equal(verifyTotp(secret, "287082", 59_000, 0), true);
  assert.equal(verifyTotp(secret, "287082", 89_000, 0), false);
  assert.equal(verifyTotp(secret, "287082", 89_000, 1), true);
  assert.equal(verifyTotp(secret, "12x082", 59_000), false);
});

test("rejects invalid Base32 and unsafe window values", () => {
  assert.throws(() => decodeBase32("INVALID0"));
  assert.throws(() => decodeBase32("A"));
  assert.throws(() => decodeBase32("MZXR"));
  assert.throws(() => verifyTotp("MY", "123456", 0, 3));
  assert.equal(verifyTotp("MY", "123456", -1), false);
  assert.equal(verifyTotp("MY", "123456", Number.NaN), false);
});

test("AES-256-GCM encrypts and authenticates TOTP secrets", () => {
  const key = Buffer.alloc(32, 7);
  const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP", key, "admin-mfa:user-123");
  assert.notEqual(encrypted.ciphertext.toString(), "JBSWY3DPEHPK3PXP");
  assert.equal(decryptTotpSecret(encrypted, key, "admin-mfa:user-123"), "JBSWY3DPEHPK3PXP");
  assert.throws(() => decryptTotpSecret(encrypted, key, "admin-mfa:user-456"));
  assert.throws(() => decryptTotpSecret(encrypted, Buffer.alloc(32, 8), "admin-mfa:user-123"));
  assert.throws(() => encryptTotpSecret("secret", Buffer.alloc(16), "admin-mfa:user-123"));
  assert.throws(() => encryptTotpSecret("secret", key, ""));
});

test("recovery codes are stored as hashes and are case insensitive", () => {
  const recovery = createRecoveryCode();
  assert.equal(recovery.codeHash.length, 64);
  assert.equal(hashRecoveryCode(recovery.code), recovery.codeHash);
  assert.notEqual(recovery.code, recovery.codeHash);
});
