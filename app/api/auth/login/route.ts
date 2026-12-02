import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, TOKEN_MAX_AGE, signToken } from "@/lib/auth";
import { handleApiError, isSecureRequest } from "@/lib/http";
import { loginSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, password } = loginSchema.parse(body);

    const expectedUser = process.env.AUTH_USER;
    const expectedPass = process.env.AUTH_PASS;

    if (!expectedUser || !expectedPass) {
      return NextResponse.json(
        { error: "El servidor no tiene configuradas las credenciales." },
        { status: 500 },
      );
    }

    if (username !== expectedUser || password !== expectedPass) {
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
