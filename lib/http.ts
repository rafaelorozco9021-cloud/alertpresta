import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Indica si la petición llegó por HTTPS (directamente o detrás de un proxy).
 * Se usa para marcar la cookie como Secure sólo cuando corresponde; así el
 * login también funciona en un despliegue local por HTTP.
 */
export function isSecureRequest(req: NextRequest): boolean {
  const forwarded = req.headers.get("x-forwarded-proto");
  if (forwarded) {
    return forwarded.split(",")[0].trim() === "https";
  }
  return req.nextUrl.protocol === "https:";
}

export function jsonError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

/** Traduce errores de Zod / Prisma / genéricos a respuestas JSON claras. */
export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Datos inválidos.",
        details: error.flatten().fieldErrors,
      },
      { status: 422 },
    );
  }

  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status },
    );
  }

  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "Ya existe un registro con ese valor único (por ejemplo, el DNI)." },
        { status: 409 },
      );
    }
    if (code === "P2025") {
      return NextResponse.json({ error: "El registro no existe." }, { status: 404 });
    }
  }

  // No exponer mensajes internos al cliente.
  console.error("[api]", error instanceof Error ? error.message : error);
  return NextResponse.json({ error: "Error interno del servidor." }, { status: 500 });
}
