import crypto from "crypto";

// Conservative execution limits per invocation
export const DEFAULT_BATCH_SIZE = 3;
export const HARD_MAX_BATCH_SIZE = 3;
export const INVOCATION_DEADLINE_BUFFER_MS = 10_000; // 10-second safety margin before Vercel 60s hard kill
export const ESTIMATED_WORST_CASE_JOB_MS = 16_000; // 15s Cloudinary timeout + 1s DB overhead
export const MIN_CRON_SECRET_BYTES = 32;

export interface AuthValidationResult {
  authorized: boolean;
  status: number;
  error?: string;
}

/**
 * Validates that CRON_SECRET meets the production structural specification.
 */
export function isValidProductionSecretFormat(secret: string): boolean {
  if (!secret || typeof secret !== "string") {
    return false;
  }

  const trimmed = secret.trim();
  if (trimmed.length === 0) {
    return false;
  }

  // 1. Check for 64-character hexadecimal format (32 bytes raw)
  const isHex64 = /^[0-9a-fA-F]{64}$/.test(trimmed);
  if (isHex64) {
    const hexBuf = Buffer.from(trimmed, "hex");
    if (hexBuf.length !== 32) return false;
  } else {
    // 2. Check for 43- or 44-character Base64/Base64URL format (32 bytes raw)
    const isBase64 = /^[A-Za-z0-9+/_-]{43,44}={0,2}$/.test(trimmed);
    if (isBase64) {
      const b64Buf = Buffer.from(trimmed, "base64");
      if (b64Buf.length < MIN_CRON_SECRET_BYTES) return false;
    } else {
      // 3. Raw UTF-8 string format: byte length must be at least 32 bytes
      if (Buffer.byteLength(trimmed, "utf-8") < MIN_CRON_SECRET_BYTES) {
        return false;
      }
    }
  }

  // Minimum character diversity to guard against repeating trivial sequences (e.g. "a".repeat(64))
  if (new Set(trimmed).size < 8) {
    return false;
  }

  // Reject obvious placeholder phrases
  const lower = trimmed.toLowerCase();
  const knownPlaceholders = [
    "change_me",
    "replace_me",
    "placeholder",
    "default_secret",
    "your_secret",
    "insert_secret",
    "production_secret",
  ];
  for (const ph of knownPlaceholders) {
    if (lower.includes(ph)) {
      return false;
    }
  }

  return true;
}

// Backward-compatible alias for existing references
export const isCryptographicallyAdequateSecret = isValidProductionSecretFormat;

/**
 * Validates the incoming Authorization header against the server's CRON_SECRET.
 * Uses timingSafeEqual to prevent side-channel timing attacks.
 * Fails closed if the secret is missing, empty, or does not meet the 32-byte specification.
 */
export function validateCronAuthorization(authHeader: string | null): AuthValidationResult {
  const cronSecret = process.env.CRON_SECRET?.trim();

  // Fail closed: Never permit execution if CRON_SECRET is unconfigured or insecure
  if (!cronSecret || !isValidProductionSecretFormat(cronSecret)) {
    return {
      authorized: false,
      status: 500,
      error:
        "CRON_CONFIGURATION_ERROR: Cron secret is unconfigured, malformed, or does not meet the 32-byte production format specification.",
    };
  }

  if (!authHeader) {
    return {
      authorized: false,
      status: 401,
      error: "UNAUTHORIZED: Missing Authorization header.",
    };
  }

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !parts[1]) {
    return {
      authorized: false,
      status: 401,
      error: "UNAUTHORIZED: Invalid Authorization header format. Expected 'Bearer <token>'.",
    };
  }

  const providedToken = parts[1];
  const expectedSecretBuffer = Buffer.from(cronSecret, "utf-8");
  const providedTokenBuffer = Buffer.from(providedToken, "utf-8");

  if (
    expectedSecretBuffer.length !== providedTokenBuffer.length ||
    !crypto.timingSafeEqual(expectedSecretBuffer, providedTokenBuffer)
  ) {
    return {
      authorized: false,
      status: 401,
      error: "UNAUTHORIZED: Invalid cron bearer token.",
    };
  }

  return { authorized: true, status: 200 };
}
