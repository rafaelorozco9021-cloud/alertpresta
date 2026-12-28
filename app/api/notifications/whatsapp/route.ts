import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";
import { rateLimit } from "@/lib/security";
import {
  evolutionConnectionState,
  normalizePhoneForWhatsApp,
  sendWhatsAppText,
  whatsappConfigured,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

async function authorized(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  if (!token) return false;
  return Boolean(await verifyToken(token));
}

export async function GET(req: NextRequest) {
  try {
    if (!(await authorized(req))) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    const configured = whatsappConfigured();
    const connection = configured
      ? await evolutionConnectionState()
      : { ok: false, state: null, error: "Evolution API no está configurada." };
    return NextResponse.json({
      configured,
      instance: process.env.EVOLUTION_INSTANCE ?? "",
      ...connection,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await authorized(req))) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    const limit = rateLimit("wa-test", 5, 60_000);
    if (!limit.ok) {
      return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 });
    }
    const body = (await req.json().catch(() => ({}))) as { phone?: string; message?: string };
    const phone = String(body.phone ?? "").trim();
    const message = String(body.message ?? "").trim().slice(0, 500) || "Prueba de WhatsApp desde AlertPresta.";
    if (!phone) {
      return NextResponse.json({ error: "Indica un número de teléfono." }, { status: 400 });
    }
    const normalized = normalizePhoneForWhatsApp(phone);
    if (!normalized) {
      return NextResponse.json({ error: "Número de teléfono inválido." }, { status: 422 });
    }
    const result = await sendWhatsAppText(normalized, message);
    return NextResponse.json(
      result.ok ? { ok: true, to: normalized } : { ok: false, error: "No se pudo enviar el mensaje." },
      { status: result.ok ? 200 : 502 },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
