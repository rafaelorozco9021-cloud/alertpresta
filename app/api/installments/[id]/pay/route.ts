import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { dateToISO, limaTodayISO } from "@/lib/date";

export const dynamic = "force-dynamic";

/**
 * Registra el pago de una cuota.
 * Reglas:
 *  - No se puede pagar una cuota ya pagada.
 *  - No se puede pagar una cuota cuya fecha de vencimiento es futura (Lima).
 *  - Al quedar todas las cuotas pagadas, el préstamo pasa a PAID.
 */
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Id inválido." }, { status: 400 });
    }

    const installment = await prisma.installment.findUnique({ where: { id } });
    if (!installment) {
      return NextResponse.json({ error: "Cuota no encontrada." }, { status: 404 });
    }
    if (installment.status === "PAID") {
      return NextResponse.json({ error: "La cuota ya está pagada." }, { status: 400 });
    }

    const todayISO = limaTodayISO();
    if (dateToISO(installment.dueDate) > todayISO) {
      return NextResponse.json(
        { error: "No se puede cobrar una cuota cuya fecha aún no llega." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.installment.update({
        where: { id },
        data: {
          status: "PAID",
          paidAt: new Date(),
          paidAmount: installment.amount,
        },
      });

      const pendingLeft = await tx.installment.count({
        where: { loanId: installment.loanId, status: "PENDING" },
      });

      if (pendingLeft === 0) {
        await tx.loan.update({
          where: { id: installment.loanId },
          data: { status: "PAID" },
        });
      }

      return updated;
    });

    return NextResponse.json({
      ok: true,
      installment: {
        id: result.id,
        loanId: result.loanId,
        number: result.number,
        status: result.status,
        paidAt: result.paidAt?.toISOString() ?? null,
        paidAmount: result.paidAmount ? Number(result.paidAmount) : null,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
