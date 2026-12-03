import crypto from "crypto";
import { NextRequest } from "next/server";

export const ADMIN_COOKIE_NAME = "ax_admin_session";

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET?.trim() || "";
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "";
  const expectedPass = process.env.ADMIN_PASSWORD || "";
  if (!expectedEmail || !expectedPass) return false;

  const emailMatch = email.trim().toLowerCase() === expectedEmail;
  const passBufA = Buffer.from(password);
  const passBufB = Buffer.from(expectedPass);
  const passMatch =
    passBufA.length === passBufB.length &&
    crypto.timingSafeEqual(passBufA, passBufB);

  return emailMatch && passMatch;
}

export function createAdminSessionToken(email: string): string | null {
  const secret = getSecret();
  if (!secret) return null;
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 hours
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): boolean {
  if (!token) return false;
  const secret = getSecret();
  if (!secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  const sigA = Buffer.from(sig);
  const sigB = Buffer.from(expectedSig);
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };
    const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase() || "";
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return parsed.email === expectedEmail;
  } catch {
    return false;
  }
}

export function isAdminRequest(req: NextRequest): boolean {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSessionToken(token);
}
