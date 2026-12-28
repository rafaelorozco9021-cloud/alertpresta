import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { limaTodayISO } from "@/lib/date";
import { summarizeInstallments } from "@/lib/loan";
import { serializeInstallment } from "@/lib/serialize";
import { AUTH_COOKIE, verifyToken } from "@/lib/auth";
import { safeEqual } from "@/lib/security";
import {
  buildDueTodayMessage,
  buildOverdueMessage,
  normalizePhoneForWhatsApp,
  sendWhatsAppText,
  whatsappConfigured,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

/**
 * Envía recordatorios WhatsApp:
 *   - Tipo 1: cuotas PENDING que vencen hoy (día Lima).
 *   - Tipo 2: cuotas PENDING atrasadas (vencimiento < hoy), con días de atraso.
 * Pensado para invocarse una vez al día con un scheduler externo.
 *
 * Autenticación: sesión de administrador o header
 *   x-notifications-token: <NOTIFICATIONS_TOKEN>
 *
 * POST ejecuta el envío. GET solo dry-run (no envía mensajes).
 */

async function authorized(req: NextRequest): Promise<boolean> {
  const expected = process.env.NOTIFICATIONS_TOKEN ?? "";
  const provided = req.headers.get("x-notifications-token") ?? "";
  if (expected && provided && safeEqual(provided, expected)) return true;

  const sessionToken = req.cookies.get(AUTH_COOKIE)?.value;
  if (sessionToken) {
    const session = await verifyToken(sessionToken);
    if (session) return true;
  }
  return false;
}

async function run(req: NextRequest, dryRun: boolean) {
  try {
    if (!(await authorized(req))) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    if (!whatsappConfigured() && !dryRun) {
      return NextResponse.json(
        { error: "Evolution API no está configurada." },
        { status: 503 },
      );
    }

    const today = limaTodayISO();

    const loans = await prisma.loan.findMany({
      where: { status: "ACTIVE" },
      include: { client: true, installments: { orderBy: { number: "asc" } } },
    });

    let dueTodayTotal = 0;
    let overdueTotal = 0;
    let sentDueToday = 0;
    let sentOverdue = 0;
    let failed = 0;
    let skippedNoPhone = 0;

    for (const loan of loans) {
      const summary = summarizeInstallments(loan.installments.map(serializeInstallment), today);

      const dueToday = summary.pending.filter((p) => p.dueToday);
      const overdue = summary.pending.filter((p) => p.overdue);
      if (dueToday.length === 0 && overdue.length === 0) continue;

      dueTodayTotal += dueToday.length;
      overdueTotal += overdue.length;

      const phone = normalizePhoneForWhatsApp(loan.client.phone);
      if (!phone) {
        skippedNoPhone += dueToday.length + overdue.length;
        continue;
      }

      const clientName = `${loan.client.firstName} ${loan.client.lastName}`.trim();

      for (const inst of dueToday) {
        if (dryRun) {
          sentDueToday += 1;
          continue;
        }
        const message = buildDueTodayMessage({
          clientName,
          loanId: loan.id,
          installmentNumber: inst.number,
          installmentAmount: inst.amount,
          paidAmount: summary.paidAmount,
          balance: summary.balance,
        });
        const result = await sendWhatsAppText(phone, message);
        if (result.ok) sentDueToday += 1;
        else failed += 1;
      }

      for (const inst of overdue) {
        if (dryRun) {
          sentOverdue += 1;
          continue;
        }
        const message = buildOverdueMessage({
          clientName,
          loanId: loan.id,
          installmentNumber: inst.number,
          installmentAmount: inst.amount,
          dueDate: inst.dueDate,
          daysLate: inst.daysLate,
          paidAmount: summary.paidAmount,
          balance: summary.balance,
        });
        const result = await sendWhatsAppText(phone, message);
        if (result.ok) sentOverdue += 1;
        else failed += 1;
      }
    }

    return NextResponse.json({
      today,
      dryRun,
      dueTodayTotal,
      overdueTotal,
      sentDueToday,
      sentOverdue,
      failed,
      skippedNoPhone,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(req: NextRequest) {
  // GET nunca envía mensajes (evita disparos por navegación/CSRF).
  return run(req, true);
}

export async function POST(req: NextRequest) {
  return run(req, false);
}
