import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/http";
import { settingsSchema } from "@/lib/validators";
import { toNumber } from "@/lib/serialize";
import type { SettingsDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_ID = 1;

async function getOrCreateSettings() {
  const existing = await prisma.setting.findUnique({ where: { id: DEFAULT_ID } });
  if (existing) return existing;

  return prisma.setting.create({
    data: {
      id: DEFAULT_ID,
      interestPercent: 10,
      frequency: "WEEKLY",
      installmentAmount: 50,
    },
  });
}

function serialize(settings: {
  interestPercent: unknown;
  frequency: string;
  installmentAmount: unknown;
}): SettingsDTO {
  return {
    interestPercent: toNumber(settings.interestPercent),
    frequency: settings.frequency as SettingsDTO["frequency"],
    installmentAmount: toNumber(settings.installmentAmount),
  };
}

export async function GET() {
  try {
    const settings = await getOrCreateSettings();
    return NextResponse.json(serialize(settings));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const data = settingsSchema.parse(body);

    const settings = await prisma.setting.upsert({
      where: { id: DEFAULT_ID },
      update: {
        interestPercent: data.interestPercent,
        frequency: data.frequency,
        installmentAmount: data.installmentAmount,
      },
      create: {
        id: DEFAULT_ID,
        interestPercent: data.interestPercent,
        frequency: data.frequency,
        installmentAmount: data.installmentAmount,
      },
    });

    return NextResponse.json(serialize(settings));
  } catch (error) {
    return handleApiError(error);
  }
}
