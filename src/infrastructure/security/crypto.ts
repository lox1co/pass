import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { Clock, IdGenerator, PasswordHasher, TokenGenerator } from "@/application/ports/services";
import { ReferralCode } from "@/domain/customer/ReferralCode";

const PARAMS = { N: 32_768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

const derive = (password: string, salt: Buffer): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, PARAMS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });

export class ScryptPasswordHasher implements PasswordHasher {
  static readonly DECOY_HASH = `scrypt$${"A".repeat(22)}$${"A".repeat(43)}`;

  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);
    const key = await derive(password, salt);
    return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
  }

  async verify(password: string, hash: string): Promise<boolean> {
    const [algorithm, salt, key] = hash.split("$");
    if (algorithm !== "scrypt" || !salt || !key) return false;
    const expected = Buffer.from(key, "base64url");
    const actual = await derive(password, Buffer.from(salt, "base64url"));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}

export class SecureTokenGenerator implements TokenGenerator {
  secret(): string {
    return randomBytes(32).toString("base64url");
  }

  referralCode(): string {
    const { ALPHABET, LENGTH } = ReferralCode;
    return Array.from({ length: LENGTH }, () => ALPHABET.charAt(randomInt(ALPHABET.length))).join("");
  }

  hash(secret: string): string {
    return createHash("sha256").update(secret).digest("hex");
  }
}

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
