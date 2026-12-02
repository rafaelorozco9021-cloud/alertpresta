import { PrismaClient } from "@prisma/client";
import { buildSchedule } from "../lib/loan";
import {
  addDaysISO,
  addMonthsISO,
  isoToUTCDate,
  limaTodayISO,
} from "../lib/date";
import type { Frequency } from "../lib/types";

const prisma = new PrismaClient();

/**
 * Crea un préstamo con su cronograma usando exactamente la misma lógica que la
 * aplicación. `paid` permite marcar cuotas pagadas indicando la fecha de pago.
 */
async function createLoan(options: {
  clientId: number;
  principal: number;
  interestPercent: number;
  frequency: Frequency;
  installmentAmount: number;
  startDate: string;
  paid?: { number: number; paidAt: Date }[];
}) {
  const schedule = buildSchedule({
    principal: options.principal,
    interestPercent: options.interestPercent,
    installmentAmount: options.installmentAmount,
    frequency: options.frequency,
    startDate: options.startDate,
  });

  const loan = await prisma.loan.create({
    data: {
      clientId: options.clientId,
      principal: options.principal,
      interestPercent: options.interestPercent,
      interestAmount: schedule.interestAmount,
      totalAmount: schedule.totalAmount,
      frequency: options.frequency,
      installmentAmount: options.installmentAmount,
      installmentsCount: schedule.installmentsCount,
      startDate: isoToUTCDate(options.startDate),
      status: "ACTIVE",
    },
  });

  const paidMap = new Map((options.paid ?? []).map((p) => [p.number, p.paidAt]));

  await prisma.installment.createMany({
    data: schedule.installments.map((item) => {
      const paidAt = paidMap.get(item.number) ?? null;
      return {
        loanId: loan.id,
        number: item.number,
        dueDate: isoToUTCDate(item.dueDate),
        amount: item.amount,
        status: paidAt ? "PAID" : "PENDING",
        paidAt,
        paidAmount: paidAt ? item.amount : null,
      };
    }),
  });

  const allPaid = schedule.installments.every((item) => paidMap.has(item.number));
  if (allPaid) {
    await prisma.loan.update({ where: { id: loan.id }, data: { status: "PAID" } });
  }

  return { loan, schedule };
}

/** Instante de pago en Lima a las 10:00 para un día calendario dado. */
function paidAtLima(iso: string): Date {
  return new Date(isoToUTCDate(iso).getTime() + 15 * 60 * 60 * 1000);
}

async function main() {
  console.log("Limpiando datos anteriores…");
  await prisma.installment.deleteMany();
  await prisma.loan.deleteMany();
  await prisma.client.deleteMany();
  await prisma.setting.deleteMany();

  await prisma.setting.create({
    data: {
      id: 1,
      interestPercent: 10,
      frequency: "WEEKLY",
      installmentAmount: 100,
    },
  });

  const today = limaTodayISO();

  const juan = await prisma.client.create({
    data: {
      firstName: "Juan",
      lastName: "Pérez Quispe",
      dni: "12345678",
      phone: "987654321",
      address: "Av. Los Próceres 123, Surco, Lima",
      notes: "Cliente de referencia. Varias cuotas atrasadas para probar cobranza.",
    },
  });

  const maria = await prisma.client.create({
    data: {
      firstName: "María",
      lastName: "Gómez Ríos",
      dni: "87654321",
      phone: "912345678",
      address: "Jr. Puno 456, Cercado de Lima",
      notes: "Segundo préstamo. Un pago registrado con atraso.",
    },
  });

  const carlos = await prisma.client.create({
    data: {
      firstName: "Carlos",
      lastName: "Ramos Díaz",
      dni: "11223344",
      phone: "955667788",
      address: "Calle Las Flores 789, San Miguel",
      notes: "Cliente al día (todas sus cuotas son futuras).",
    },
  });

  const ana = await prisma.client.create({
    data: {
      firstName: "Ana",
      lastName: "Torres Vega",
      dni: "55667788",
      phone: "933221144",
      address: "Av. Arequipa 1010, Lince",
      notes: "Préstamo ya pagado en su totalidad.",
    },
  });

  // --- Juan: préstamo semanal con cuotas pasadas, una pagada, 3 atrasadas,
  //     una que vence hoy y varias futuras.
  const juanStart = addDaysISO(today, -35);
  await createLoan({
    clientId: juan.id,
    principal: 1000,
    interestPercent: 10,
    frequency: "WEEKLY",
    installmentAmount: 100,
    startDate: juanStart,
    paid: [{ number: 1, paidAt: paidAtLima(addDaysISO(juanStart, 7)) }],
  });

  // --- María: préstamo mensual con un pago tardío, una cuota que vence hoy y
  //     una futura.
  const mariaStart = addMonthsISO(today, -2);
  const mariaFirstDue = addMonthsISO(mariaStart, 1);
  await createLoan({
    clientId: maria.id,
    principal: 500,
    interestPercent: 15,
    frequency: "MONTHLY",
    installmentAmount: 200,
    startDate: mariaStart,
    paid: [{ number: 1, paidAt: paidAtLima(addDaysISO(today, -10)) }],
  });

  // --- Carlos: préstamo diario que empieza hoy; todas sus cuotas son futuras.
  await createLoan({
    clientId: carlos.id,
    principal: 300,
    interestPercent: 10,
    frequency: "DAILY",
    installmentAmount: 50,
    startDate: today,
  });

  // --- Ana: préstamo semanal ya pagado por completo.
  const anaStart = addDaysISO(today, -21);
  await createLoan({
    clientId: ana.id,
    principal: 200,
    interestPercent: 10,
    frequency: "WEEKLY",
    installmentAmount: 110,
    startDate: anaStart,
    paid: [
      { number: 1, paidAt: paidAtLima(addDaysISO(anaStart, 7)) },
      { number: 2, paidAt: paidAtLima(addDaysISO(anaStart, 14)) },
    ],
  });

  console.log("Seed completado:");
  console.log(`  - Juan Pérez: cronograma semanal (1 pagada, 3 atrasadas, 1 vence hoy).`);
  console.log(`  - María Gómez: cronograma mensual (1 pagada con atraso, 1 vence hoy).`);
  console.log(`  - Carlos Ramos: cronograma diario (todas futuras).`);
  console.log(`  - Ana Torres: préstamo pagado por completo.`);
  console.log(`  - Primera cuota de María venció el ${mariaFirstDue}.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
