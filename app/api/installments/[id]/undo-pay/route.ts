import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Deshace el pago de una cuota. Sólo se permite deshacer el último pago
 * registrado del préstamo, para evitar inconsistencias en el historial.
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
    if (installment.status !== "PAID") {
      return NextResponse.json({ error: "La cuota no está pagada." }, { status: 400 });
    }

    const lastPaid = await prisma.installment.findFirst({
      where: { loanId: installment.loanId, status: "PAID" },
      orderBy: [{ paidAt: "desc" }, { number: "desc" }],
    });

    if (!lastPaid || lastPaid.id !== id) {
      return NextResponse.json(
        { error: "Solo puedes deshacer el último pago registrado del préstamo." },
        { status: 400 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.installment.update({
        where: { id },
        data: { status: "PENDING", paidAt: null, paidAmount: null },
      });
      await tx.loan.update({
        where: { id: installment.loanId },
        data: { status: "ACTIVE" },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
