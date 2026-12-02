import { SignJWT, jwtVerify } from "jose";

export const AUTH_COOKIE = "alertpresta_token";
export const TOKEN_MAX_AGE = 60 * 60 * 24 * 7; // 7 días

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET no está configurado en el entorno");
  }
  return new TextEncoder().encode(secret);
}

export async function signToken(user: string): Promise<string> {
  return new SignJWT({ user })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setIssuedAt()
    .setExpirationTime(`${TOKEN_MAX_AGE}s`)
    .sign(getSecret());
}

export async function verifyToken(token: string): Promise<{ user?: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload as { user?: string };
  } catch {
    return null;
  }
}
