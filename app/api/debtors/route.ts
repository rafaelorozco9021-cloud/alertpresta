import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { limaTodayISO } from "@/lib/date";
import { round2 } from "@/lib/loan";
import { serializeClient, serializeInstallment } from "@/lib/serialize";
import type { DebtorRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Lista de clientes con deuda pendiente.
 * El saldo sólo considera cuotas PENDING de préstamos ACTIVOS.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filter = searchParams.get("filter") ?? "all";
    const search = (searchParams.get("search") ?? "").trim().toLowerCase();

    const todayISO = limaTodayISO();

    const clients = await prisma.client.findMany({
      where: { loans: { some: { status: "ACTIVE" } } },
      include: {
        loans: {
          where: { status: "ACTIVE" },
          include: { installments: true },
        },
      },
    });

    const rows: DebtorRow[] = [];

    for (const client of clients) {
      let balance = 0;
      let overdueCount = 0;
      let overdueAmount = 0;
      let nextDue: string | null = null;

      for (const loan of client.loans) {
        for (const raw of loan.installments) {
          if (raw.status !== "PENDING") continue;
          const inst = serializeInstallment(raw);
          balance += inst.amount;
          if (inst.dueDate < todayISO) {
            overdueCount += 1;
            overdueAmount += inst.amount;
          }
          if (nextDue === null || inst.dueDate < nextDue) {
            nextDue = inst.dueDate;
          }
        }
      }

      if (balance <= 0) continue;

      const fullText = `${client.firstName} ${client.lastName} ${client.dni}`.toLowerCase();
      if (search && !fullText.includes(search)) continue;
      if (filter === "overdue" && overdueCount === 0) continue;
      if (filter === "ontime" && overdueCount > 0) continue;

      rows.push({
        client: serializeClient(client, client.loans.length),
        balance: round2(balance),
        nextDue,
        overdueCount,
        overdueAmount: round2(overdueAmount),
        loansCount: client.loans.length,
      });
    }

    // Atrasos primero; luego por la fecha de pago más próxima.
    rows.sort(
      (a, b) =>
        b.overdueCount - a.overdueCount ||
        (a.nextDue ?? "9999-12-31").localeCompare(b.nextDue ?? "9999-12-31") ||
        a.client.lastName.localeCompare(b.client.lastName),
    );

    return NextResponse.json(rows);
  } catch (error) {
    return handleApiError(error);
  }
}
