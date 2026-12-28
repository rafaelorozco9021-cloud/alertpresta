import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, TOKEN_MAX_AGE, signToken } from "@/lib/auth";
import { handleApiError, isSecureRequest } from "@/lib/http";
import { loginSchema } from "@/lib/validators";
import { clientIp, rateLimit, safeEqual } from "@/lib/security";

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    const limit = rateLimit(`login:${ip}`, 10, 10 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { error: "Demasiados intentos. Intenta más tarde." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 },
      );
    }
    const { username, password } = parsed.data;

    const expectedUser = process.env.AUTH_USER ?? "";
    const expectedPass = process.env.AUTH_PASS ?? "";

    if (!expectedUser || !expectedPass) {
      return NextResponse.json(
        { error: "El servidor no tiene configuradas las credenciales." },
        { status: 500 },
      );
    }

    const userOk = safeEqual(username, expectedUser);
    const passOk = safeEqual(password, expectedPass);
    if (!userOk || !passOk) {
      return NextResponse.json(
        { error: "Usuario o contraseña incorrectos." },
        { status: 401 },
      );
    }

    const token = await signToken(username);

    const response = NextResponse.json({ ok: true, user: username });
    response.cookies.set({
      name: AUTH_COOKIE,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(req),
      path: "/",
      maxAge: TOKEN_MAX_AGE,
    });

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
