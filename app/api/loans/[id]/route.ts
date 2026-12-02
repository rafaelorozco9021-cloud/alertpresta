import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { dateToISO, limaTodayISO } from "@/lib/date";
import { summarizeInstallments } from "@/lib/loan";
import { serializeClient, serializeInstallment, toNumber } from "@/lib/serialize";
import type { LoanDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const loan = await prisma.loan.findUnique({
      where: { id },
      include: {
        client: true,
        installments: { orderBy: { number: "asc" } },
      },
    });

    if (!loan) {
      return NextResponse.json({ error: "Préstamo no encontrado." }, { status: 404 });
    }

    const items = loan.installments.map(serializeInstallment);
    const summary = summarizeInstallments(items, limaTodayISO());

    const dto: LoanDTO = {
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
      nextDue: summary.pending[0]?.dueDate ?? null,
      installments: items,
    };

    return NextResponse.json(dto);
  } catch (error) {
    return handleApiError(error);
  }
}
