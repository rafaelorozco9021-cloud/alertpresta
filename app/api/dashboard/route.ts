import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { diffDaysISO, limaTodayISO } from "@/lib/date";
import { round2 } from "@/lib/loan";
import { serializeInstallment, toNumber } from "@/lib/serialize";
import type { DashboardDTO, DashboardInstallmentRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const todayISO = limaTodayISO();

    const loans = await prisma.loan.findMany({
      include: { client: true, installments: true },
    });

    let totalPrestado = 0;
    let totalPorCobrar = 0;
    let totalCobrado = 0;
    let montoAtrasado = 0;
    let montoVenceHoy = 0;

    const deudores = new Set<number>();
    const cobrosDeHoy: DashboardInstallmentRow[] = [];
    const pagosAtrasados: DashboardInstallmentRow[] = [];

    for (const loan of loans) {
      totalPrestado += toNumber(loan.principal);

      for (const raw of loan.installments) {
        const inst = serializeInstallment(raw);

        if (inst.status === "PAID") {
          totalCobrado += inst.paidAmount ?? inst.amount;
          continue;
        }

        totalPorCobrar += inst.amount;
        deudores.add(loan.clientId);

        const base: DashboardInstallmentRow = {
          id: inst.id,
          number: inst.number,
          dueDate: inst.dueDate,
          amount: inst.amount,
          daysLate: 0,
          loanId: loan.id,
          clientId: loan.clientId,
          clientName: `${loan.client.firstName} ${loan.client.lastName}`.trim(),
          dni: loan.client.dni,
        };

        if (inst.dueDate < todayISO) {
          montoAtrasado += inst.amount;
          pagosAtrasados.push({
            ...base,
            daysLate: diffDaysISO(inst.dueDate, todayISO),
          });
        } else if (inst.dueDate === todayISO) {
          montoVenceHoy += inst.amount;
          cobrosDeHoy.push(base);
        }
      }
    }

    cobrosDeHoy.sort((a, b) => a.clientName.localeCompare(b.clientName));
    pagosAtrasados.sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || a.clientName.localeCompare(b.clientName),
    );

    const payload: DashboardDTO = {
      totalPrestado: round2(totalPrestado),
      totalPorCobrar: round2(totalPorCobrar),
      totalCobrado: round2(totalCobrado),
      clientesConDeuda: deudores.size,
      cuotasAtrasadas: pagosAtrasados.length,
      montoAtrasado: round2(montoAtrasado),
      cuotasVencenHoy: cobrosDeHoy.length,
      montoVenceHoy: round2(montoVenceHoy),
      cobrosDeHoy,
      pagosAtrasados,
    };

    return NextResponse.json(payload);
  } catch (error) {
    return handleApiError(error);
  }
}
