import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { renewLoanSchema } from "@/lib/validators";
import { dateToISO, isoToUTCDate, isValidISODate, limaTodayISO } from "@/lib/date";
import { buildSchedule, summarizeInstallments } from "@/lib/loan";
import { serializeClient, serializeInstallment, toNumber } from "@/lib/serialize";
import { notifyLoanCreated } from "@/lib/whatsapp";
import type { LoanDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_INSTALLMENTS = 1000;

/**
 * Renovar un crédito:
 *   1. Salda el crédito anterior por completo: todas las cuotas PENDING pasan
 *      a PAID (pago único de todo lo que resta, sin importar el vencimiento) y
 *      el préstamo pasa a PAID.
 *   2. Crea un nuevo crédito inmediatamente para el mismo cliente.
 * Regla: un cliente no puede tener dos créditos activos a la vez; la renovación
 * es la excepción porque el anterior se cancela en la misma transacción.
 * Parámetros del nuevo crédito: desde Configuración (Setting id=1).
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const data = renewLoanSchema.parse(body);

    const startDateISO = data.startDate ?? limaTodayISO();
    if (!isValidISODate(startDateISO)) {
      return NextResponse.json(
        { error: "La fecha de inicio no es válida." },
        { status: 422 },
      );
    }

    const loan = await prisma.loan.findUnique({
      where: { id },
      include: { client: true },
    });
    if (!loan) {
      return NextResponse.json({ error: "Préstamo no encontrado." }, { status: 404 });
    }
    if (loan.status === "PAID") {
      return NextResponse.json(
        { error: "El préstamo ya está pagado; crea un nuevo crédito directamente." },
        { status: 409 },
      );
    }

    // Parámetros del nuevo crédito: siempre desde la configuración.
    const settings = await prisma.setting.findUnique({ where: { id: 1 } });
    const interestPercent = settings ? toNumber(settings.interestPercent) : 10;
    const frequency = settings?.frequency ?? "WEEKLY";
    const installmentAmount = settings ? toNumber(settings.installmentAmount) : 50;

    const schedule = buildSchedule({
      principal: data.principal,
      interestPercent,
      installmentAmount,
      frequency,
      startDate: startDateISO,
    });

    if (schedule.installmentsCount > MAX_INSTALLMENTS) {
      return NextResponse.json(
        {
          error: `El cronograma generaría ${schedule.installmentsCount} cuotas (máximo ${MAX_INSTALLMENTS}). Aumenta el monto de la cuota.`,
        },
        { status: 422 },
      );
    }

    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      // 1. Saldar el crédito anterior por completo (todo lo que resta).
      const pending = await tx.installment.findMany({
        where: { loanId: id, status: "PENDING" },
      });
      for (const inst of pending) {
        await tx.installment.update({
          where: { id: inst.id },
          data: { status: "PAID", paidAt: now, paidAmount: inst.amount },
        });
      }
      await tx.loan.update({ where: { id }, data: { status: "PAID" } });

      // Salvaguarda: no puede quedar otro crédito activo del mismo cliente.
      const otherActive = await tx.loan.count({
        where: { clientId: loan.clientId, status: "ACTIVE", id: { not: id } },
      });
      if (otherActive > 0) {
        throw new Error("PREVIOUS_LOAN_UNPAID");
      }

      // 2. Crear el nuevo crédito.
      const newLoan = await tx.loan.create({
        data: {
          clientId: loan.clientId,
          principal: data.principal,
          interestPercent,
          interestAmount: schedule.interestAmount,
          totalAmount: schedule.totalAmount,
          frequency,
          installmentAmount,
          installmentsCount: schedule.installmentsCount,
          startDate: isoToUTCDate(startDateISO),
          status: "ACTIVE",
        },
      });

      await tx.installment.createMany({
        data: schedule.installments.map((item) => ({
          loanId: newLoan.id,
          number: item.number,
          dueDate: isoToUTCDate(item.dueDate),
          amount: item.amount,
          status: "PENDING",
        })),
      });

      return tx.loan.findUniqueOrThrow({
        where: { id: newLoan.id },
        include: { client: true, installments: { orderBy: { number: "asc" } } },
      });
    });

    // WhatsApp con los datos del nuevo crédito (no bloquea).
    const firstInstallment = created.installments[0];
    const wa = await notifyLoanCreated({
      phone: created.client.phone,
      clientName: `${created.client.firstName} ${created.client.lastName}`.trim(),
      loanId: created.id,
      principal: toNumber(created.principal),
      totalAmount: toNumber(created.totalAmount),
      installmentAmount: toNumber(created.installmentAmount),
      installmentsCount: created.installmentsCount,
      frequency: created.frequency,
      firstDueDate: firstInstallment
        ? dateToISO(firstInstallment.dueDate)
        : dateToISO(created.startDate),
    });
    if (wa && !wa.ok) {
      console.warn(`[whatsapp] no se pudo notificar renovación #${created.id}: ${wa.error}`);
    }

    const items = created.installments.map(serializeInstallment);
    const summary = summarizeInstallments(items, limaTodayISO());
    const dto: LoanDTO = {
      id: created.id,
      clientId: created.clientId,
      principal: toNumber(created.principal),
      interestPercent: toNumber(created.interestPercent),
      interestAmount: toNumber(created.interestAmount),
      totalAmount: toNumber(created.totalAmount),
      frequency: created.frequency,
      installmentAmount: toNumber(created.installmentAmount),
      installmentsCount: created.installmentsCount,
      startDate: dateToISO(created.startDate),
      status: created.status,
      createdAt: created.createdAt.toISOString(),
      client: serializeClient(created.client),
      summary,
      nextDue: summary.pending[0]?.dueDate ?? null,
      installments: items,
    };

    return NextResponse.json(dto, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PREVIOUS_LOAN_UNPAID") {
      return NextResponse.json(
        { error: "Pague el préstamo anterior antes de solicitar un nuevo crédito.", code: "PREVIOUS_LOAN_UNPAID" },
        { status: 409 },
      );
    }
    return handleApiError(error);
  }
}
