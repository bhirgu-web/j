import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  createHash,
  timingSafeEqual,
} from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

export type EncryptedTotpSecret = {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
};

export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function encodeBase32(input: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(input: string): Buffer {
  const normalized = input.replace(/=+$/, "").toUpperCase();
  if (
    !normalized ||
    !/^[A-Z2-7]+$/.test(normalized) ||
    [1, 3, 6].includes(normalized.length % 8)
  ) {
    throw new Error("Invalid Base32 secret.");
  }
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const character of normalized) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new Error("Invalid Base32 padding bits.");
  }
  return Buffer.from(output);
}

function totpAtCounter(secret: Buffer, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % (10 ** TOTP_DIGITS)).padStart(TOTP_DIGITS, "0");
}

export function matchTotpCounter(
  base32Secret: string,
  submittedCode: string,
  nowMs = Date.now(),
  allowedWindow = 1,
): number | null {
  if (!/^\\d{6}$/.test(submittedCode)) return null;
  if (!Number.isFinite(nowMs) || nowMs < 0) return null;
  if (!Number.isInteger(allowedWindow) || allowedWindow < 0 || allowedWindow > 2) {
    throw new Error("TOTP allowed window must be an integer from 0 to 2.");
  }
  const secret = decodeBase32(base32Secret);
  const submitted = Buffer.from(submittedCode, "ascii");
  const currentCounter = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
  let matchedCounter: number | null = null;
  // Evaluate every permitted counter; do not return early on a match.
  for (let offset = -allowedWindow; offset <= allowedWindow; offset += 1) {
    const counter = currentCounter + offset;
    if (counter < 0) continue;
    const candidate = Buffer.from(totpAtCounter(secret, counter), "ascii");
    if (timingSafeEqual(candidate, submitted)) matchedCounter = counter;
  }
  return matchedCounter;
}

export function verifyTotp(
  base32Secret: string,
  submittedCode: string,
  nowMs = Date.now(),
  allowedWindow = 1,
): boolean {
  return matchTotpCounter(base32Secret, submittedCode, nowMs, allowedWindow) !== null;
}

export function encryptTotpSecret(
  plaintextSecret: string,
  encryptionKey: Buffer,
  associatedData: string,
): EncryptedTotpSecret {
  if (encryptionKey.length !== 32) throw new Error("MFA encryption key must be exactly 32 bytes.");
  if (!associatedData) throw new Error("MFA secret associated data is required.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(plaintextSecret, "utf8"),
    cipher.final(),
  ]);
  return { ciphertext, iv, authTag: cipher.getAuthTag() };
}

export function decryptTotpSecret(
  encrypted: EncryptedTotpSecret,
  encryptionKey: Buffer,
  associatedData: string,
): string {
  if (encryptionKey.length !== 32) throw new Error("MFA encryption key must be exactly 32 bytes.");
  if (!associatedData) throw new Error("MFA secret associated data is required.");
  if (encrypted.iv.length !== 12 || encrypted.authTag.length !== 16) {
    throw new Error("Invalid encrypted MFA secret parameters.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, encrypted.iv);
  decipher.setAAD(Buffer.from(associatedData, "utf8"));
  decipher.setAuthTag(encrypted.authTag);
  return Buffer.concat([
    decipher.update(encrypted.ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

export function createRecoveryCode(): { code: string; codeHash: string } {
  const code = randomBytes(12).toString("base64url").toUpperCase();
  return {
    code,
    codeHash: createHash("sha256").update(code, "utf8").digest("hex"),
  };
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase(), "utf8").digest("hex");
}
