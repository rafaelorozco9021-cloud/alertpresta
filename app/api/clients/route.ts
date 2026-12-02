import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { clientCreateSchema } from "@/lib/validators";
import { serializeClient, toNumber } from "@/lib/serialize";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") ?? "").trim();
    const activeParam = searchParams.get("active");

    const where: Prisma.ClientWhereInput = {};

    if (activeParam === "1" || activeParam === "true") where.active = true;
    if (activeParam === "0" || activeParam === "false") where.active = false;

    if (search) {
      const tokens = search.split(/\s+/).filter(Boolean);
      where.AND = tokens.map((token) => ({
        OR: [
          { firstName: { contains: token, mode: "insensitive" } },
          { lastName: { contains: token, mode: "insensitive" } },
          { dni: { contains: token } },
        ],
      }));
    }

    const clients = await prisma.client.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { loans: true } } },
    });

    return NextResponse.json(
      clients.map((client) => serializeClient(client, client._count.loans)),
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const data = clientCreateSchema.parse(body);

    const client = await prisma.client.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        dni: data.dni,
        phone: data.phone ?? null,
        address: data.address ?? null,
        notes: data.notes ?? null,
      },
    });

    return NextResponse.json(serializeClient(client, 0), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
