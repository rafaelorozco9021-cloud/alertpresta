import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";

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
        error: "Datos inválidos",
        details: error.flatten().fieldErrors,
      },
      { status: 422 },
    );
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

  if (error instanceof Error && error.message) {
    // Errores de negocio lanzados intencionalmente.
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  console.error(error);
  return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
}
