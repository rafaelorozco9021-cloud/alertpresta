import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { dateToISO, limaTodayISO } from "@/lib/date";
import { round2, summarizeInstallments } from "@/lib/loan";
import { serializeClientPrivate, serializeInstallment, toNumber } from "@/lib/serialize";
import type { DebtorDetail, DebtorLoan, DebtorTotals } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Detalle para el modal de cobranza: cliente, préstamos activos, cuotas
 * pendientes (con flags de atraso) y cuotas pagadas.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { clientId: string } },
) {
  try {
    const clientId = Number(params.clientId);
    if (!Number.isInteger(clientId) || clientId <= 0) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: {
        loans: {
          where: { status: "ACTIVE" },
          orderBy: { createdAt: "desc" },
          include: { installments: { orderBy: { number: "asc" } } },
        },
      },
    });

    if (!client) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    const todayISO = limaTodayISO();
    const totals: DebtorTotals = {
      principal: 0,
      interest: 0,
      total: 0,
      paid: 0,
      balance: 0,
      overdueCount: 0,
      overdueAmount: 0,
    };

    const loans: DebtorLoan[] = client.loans.map((loan) => {
      const items = loan.installments.map(serializeInstallment);
      const summary = summarizeInstallments(items, todayISO);

      // La única cuota que se puede "deshacer" es la pagada más recientemente.
      const lastPaid = loan.installments
        .filter((inst) => inst.status === "PAID" && inst.paidAt !== null)
        .sort(
          (a, b) =>
            (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0) ||
            b.number - a.number,
        )[0];

      totals.principal += toNumber(loan.principal);
      totals.interest += toNumber(loan.interestAmount);
      totals.total += toNumber(loan.totalAmount);
      totals.paid += summary.paidAmount;
      totals.balance += summary.balance;
      totals.overdueCount += summary.overdueCount;
      totals.overdueAmount += summary.overdueAmount;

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
        client: serializeClientPrivate(client),
        summary,
        nextDue: summary.pending[0]?.dueDate ?? null,
        pending: summary.pending,
        paid: summary.paid,
        lastPaidId: lastPaid?.id ?? null,
      };
    });

    totals.principal = round2(totals.principal);
    totals.interest = round2(totals.interest);
    totals.total = round2(totals.total);
    totals.paid = round2(totals.paid);
    totals.balance = round2(totals.balance);
    totals.overdueAmount = round2(totals.overdueAmount);

    const detail: DebtorDetail = {
      client: serializeClientPrivate(client, client.loans.length),
      totals,
      loans,
    };

    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
