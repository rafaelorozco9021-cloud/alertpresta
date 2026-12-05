import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { loanCreateSchema } from "@/lib/validators";
import { dateToISO, isoToUTCDate, isValidISODate, limaTodayISO } from "@/lib/date";
import { buildSchedule, summarizeInstallments } from "@/lib/loan";
import { serializeClient, serializeInstallment, toNumber } from "@/lib/serialize";
import { buildLoanCreatedMessage, sendWhatsAppText } from "@/lib/whatsapp";
import type { LoanDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_INSTALLMENTS = 1000;

type LoanWithRelations = Prisma.LoanGetPayload<{
  include: { client: true; installments: true };
}>;

function toLoanDTO(loan: LoanWithRelations, todayISO: string): LoanDTO {
  const items = loan.installments.map(serializeInstallment);
  const summary = summarizeInstallments(items, todayISO);
  const nextDue = summary.pending[0]?.dueDate ?? null;

  return {
    id: loan.id,
    clientId: loan.clientId,
    principal: toNumber(loan.principal),
    interestPercent: toNumber(loan.interestPercent),
    interestAmount: toNumber(loan.interestAmount),
    totalAmount: toNumber(loan.totalAmount),
    frequency: loan.frequency,
    installmentAmount: toNumber(loan.installmentAmount),
    installmentsCount: loan.installmentsCount,
    startDate: dateToISO(loan.startDate),
    status: loan.status,
    createdAt: loan.createdAt.toISOString(),
    client: serializeClient(loan.client),
    summary,
    nextDue,
    installments: items,
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("clientId");
    const status = searchParams.get("status");
    const search = (searchParams.get("search") ?? "").trim();

    const where: Prisma.LoanWhereInput = {};
    if (clientId) {
      const id = Number(clientId);
      if (Number.isInteger(id) && id > 0) where.clientId = id;
    }
    if (status === "ACTIVE" || status === "PAID") where.status = status;
    if (search) {
      where.client = {
        is: {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
            { dni: { contains: search } },
          ],
        },
      };
    }

    const loans = await prisma.loan.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { client: true, installments: true },
    });

    const todayISO = limaTodayISO();
    return NextResponse.json(loans.map((loan) => toLoanDTO(loan, todayISO)));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = loanCreateSchema.parse(body);

    if (!isValidISODate(data.startDate)) {
      return NextResponse.json(
        { error: "La fecha de inicio no es válida." },
        { status: 422 },
      );
    }

    const client = await prisma.client.findUnique({ where: { id: data.clientId } });
    if (!client) {
      return NextResponse.json({ error: "El cliente no existe." }, { status: 404 });
    }
    if (!client.active) {
      return NextResponse.json(
        { error: "El cliente está desactivado. Actívalo antes de crear un préstamo." },
        { status: 400 },
      );
    }

    // Parámetros: siempre desde la configuración (Setting id=1).
    const settings = await prisma.setting.findUnique({ where: { id: 1 } });
    const interestPercent = settings ? toNumber(settings.interestPercent) : 10;
    const frequency = settings?.frequency ?? "WEEKLY";
    const installmentAmount = settings ? toNumber(settings.installmentAmount) : 50;

    const schedule = buildSchedule({
      principal: data.principal,
      interestPercent,
      installmentAmount,
      frequency,
      startDate: data.startDate,
    });

    if (schedule.installmentsCount > MAX_INSTALLMENTS) {
      return NextResponse.json(
        {
          error: `El cronograma generaría ${schedule.installmentsCount} cuotas (máximo ${MAX_INSTALLMENTS}). Aumenta el monto de la cuota.`,
        },
        { status: 422 },
      );
    }

    // El préstamo y sus cuotas se crean juntos o no se crea nada.
    const created = await prisma.$transaction(async (tx) => {
      const loan = await tx.loan.create({
        data: {
          clientId: data.clientId,
          principal: data.principal,
          interestPercent,
          interestAmount: schedule.interestAmount,
          totalAmount: schedule.totalAmount,
          frequency,
          installmentAmount,
          installmentsCount: schedule.installmentsCount,
          startDate: isoToUTCDate(data.startDate),
          status: "ACTIVE",
        },
      });

      await tx.installment.createMany({
        data: schedule.installments.map((item) => ({
          loanId: loan.id,
          number: item.number,
          dueDate: isoToUTCDate(item.dueDate),
          amount: item.amount,
          status: "PENDING",
        })),
      });

      return tx.loan.findUniqueOrThrow({
        where: { id: loan.id },
        include: {
          client: true,
          installments: { orderBy: { number: "asc" } },
        },
      });
    });

    // Notificación WhatsApp con los datos del préstamo (no bloquea la creación).
    if (created.client.phone) {
      const firstInstallment = created.installments[0];
      const message = buildLoanCreatedMessage({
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
      const wa = await sendWhatsAppText(created.client.phone, message);
      if (!wa.ok) {
        console.warn(`[whatsapp] no se pudo notificar préstamo #${created.id}: ${wa.error}`);
      }
    }

    return NextResponse.json(toLoanDTO(created, limaTodayISO()), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
