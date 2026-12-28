import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { clientUpdateSchema } from "@/lib/validators";
import { serializeClient, serializeClientPrivate } from "@/lib/serialize";

export const dynamic = "force-dynamic";

function parseId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseId(params.id);
    if (!id) return NextResponse.json({ error: "Id inválido." }, { status: 400 });

    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        loans: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            principal: true,
            totalAmount: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!client) {
      return NextResponse.json({ error: "Cliente no encontrado." }, { status: 404 });
    }

    return NextResponse.json({
      ...serializeClientPrivate(client, client.loans.length),
      loans: client.loans.map((loan) => ({
        id: loan.id,
        principal: Number(loan.principal),
        totalAmount: Number(loan.totalAmount),
        status: loan.status,
        createdAt: loan.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseId(params.id);
    if (!id) return NextResponse.json({ error: "Id inválido." }, { status: 400 });

    const body = await req.json().catch(() => null);
    const data = clientUpdateSchema.parse(body);

    const client = await prisma.client.update({
      where: { id },
      data: {
        ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
        ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
        ...(data.dni !== undefined ? { dni: data.dni } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.active !== undefined ? { active: data.active } : {}),
      },
    });

    return NextResponse.json(serializeClientPrivate(client));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const id = parseId(params.id);
    if (!id) return NextResponse.json({ error: "Id inválido." }, { status: 400 });

    const loanCount = await prisma.loan.count({ where: { clientId: id } });
    if (loanCount > 0) {
      return NextResponse.json(
        {
          error:
            "No se puede eliminar un cliente con préstamos. Puedes desactivarlo en su lugar.",
        },
        { status: 409 },
      );
    }

    await prisma.client.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
