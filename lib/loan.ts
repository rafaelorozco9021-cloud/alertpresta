// Lógica pura de préstamos. No depende de Prisma ni del servidor, por lo que
// se reutiliza en las rutas API, en la vista previa del navegador y en el seed.

import { addDaysISO, addMonthsISO, diffDaysISO, limaISOFromInstant } from "./date";
import type {
  Frequency,
  InstallmentDTO,
  InstallmentSummary,
  PaidInstallment,
  PendingInstallment,
} from "./types";

/** Redondeo monetario a 2 decimales (evita errores de coma flotante). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * La cuota depende del monto prestado SIN intereses: 5% del capital.
 * (El interés no entra en la base de la cuota.)
 */
export const INSTALLMENT_PERCENT_OF_PRINCIPAL = 5;

/**
 * Interés fijo de los préstamos: 20% calculado una sola vez al crear el
 * préstamo y sumado al total a pagar. NO es interés diario/compuesto.
 */
export const LOAN_INTEREST_PERCENT = 20;

/** Frecuencia fija de cobro de los préstamos (pago diario, no interés diario). */
export const LOAN_FREQUENCY: Frequency = "DAILY";

/**
 * Monto de cuota que corresponde según el capital (5% del prestado).
 * Ej.: S/100 -> S/5, S/200 -> S/10, S/300 -> S/15, S/400 -> S/20, S/500 -> S/25.
 * Mínimo S/0.01. No depende de la configuración.
 */
export function computeInstallmentAmount(principal: number): number {
  return Math.max(0.01, round2(principal * (INSTALLMENT_PERCENT_OF_PRINCIPAL / 100)));
}

/** Suma un período de cobro a una fecha YYYY-MM-DD según la frecuencia. */
export function addPeriod(iso: string, periods: number, frequency: Frequency): string {
  switch (frequency) {
    case "DAILY":
      return addDaysISO(iso, periods);
    case "WEEKLY":
      return addDaysISO(iso, periods * 7);
    case "MONTHLY":
      return addMonthsISO(iso, periods);
  }
}

export interface ScheduleInput {
  principal: number;
  interestPercent: number;
  installmentAmount: number;
  frequency: Frequency;
  startDate: string;
}

export interface ScheduleItem {
  number: number;
  dueDate: string;
  amount: number;
}

export interface ScheduleResult {
  principal: number;
  interestAmount: number;
  totalAmount: number;
  installmentsCount: number;
  installments: ScheduleItem[];
}

/**
 * Calcula el cronograma de un préstamo con interés simple sobre el capital:
 *   interés        = capital × (porcentaje / 100)
 *   total a pagar  = capital + interés
 *   nº de cuotas   = ceil(total / monto de cuota)
 * La última cuota absorbe el saldo restante para que la suma sea exacta.
 * La primera cuota vence un período después de la fecha de inicio.
 */
export function buildSchedule(input: ScheduleInput): ScheduleResult {
  const principal = round2(input.principal);
  const interestPercent = input.interestPercent;
  const installmentAmount = round2(input.installmentAmount);

  if (!Number.isFinite(principal) || principal <= 0) {
    throw new Error("El capital debe ser mayor a 0");
  }
  if (!Number.isFinite(installmentAmount) || installmentAmount <= 0) {
    throw new Error("El monto de la cuota debe ser mayor a 0");
  }

  const interestAmount = round2(principal * (interestPercent / 100));
  const totalAmount = round2(principal + interestAmount);

  // toFixed(6) elimina el ruido de coma flotante antes del ceil.
  const rawCount = Number((totalAmount / installmentAmount).toFixed(6));
  const installmentsCount = Math.max(1, Math.ceil(rawCount));

  const installments: ScheduleItem[] = [];
  let remaining = totalAmount;

  for (let i = 1; i <= installmentsCount; i++) {
    const isLast = i === installmentsCount;
    const amount = isLast ? round2(remaining) : Math.min(installmentAmount, round2(remaining));
    remaining = round2(remaining - amount);
    installments.push({
      number: i,
      dueDate: addPeriod(input.startDate, i, input.frequency),
      amount,
    });
  }

  return {
    principal,
    interestAmount,
    totalAmount,
    installmentsCount,
    installments,
  };
}

/**
 * Resume cuotas: pagado, saldo, atrasos y listas para la UI.
 * "Atrasada" NO se guarda: se calcula comparando el día de vencimiento con
 * el día de hoy en America/Lima (recibido como todayISO).
 */
export function summarizeInstallments(
  items: InstallmentDTO[],
  todayISO: string,
): InstallmentSummary {
  let paidAmount = 0;
  let paidCount = 0;
  let balance = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  const pending: PendingInstallment[] = [];
  const paid: PaidInstallment[] = [];

  for (const item of items) {
    if (item.status === "PAID") {
      paidAmount += item.paidAmount ?? item.amount;
      paidCount += 1;

      const paidLima = item.paidAt ? limaISOFromInstant(new Date(item.paidAt)) : null;
      paid.push({
        ...item,
        late: paidLima !== null && paidLima > item.dueDate,
      });
      continue;
    }

    balance += item.amount;
    const overdue = item.dueDate < todayISO;
    const dueToday = item.dueDate === todayISO;
    const daysLate = overdue ? diffDaysISO(item.dueDate, todayISO) : 0;

    if (overdue) {
      overdueCount += 1;
      overdueAmount += item.amount;
    }

    pending.push({ ...item, overdue, dueToday, daysLate });
  }

  // Cuotas por cobrar: de la más antigua a la más nueva.
  pending.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number);
  // Historial: pagos más recientes primero.
  paid.sort((a, b) => (b.paidAt ?? "").localeCompare(a.paidAt ?? "") || b.number - a.number);

  return {
    paidAmount: round2(paidAmount),
    balance: round2(balance),
    paidCount,
    totalCount: items.length,
    overdueCount,
    overdueAmount: round2(overdueAmount),
    pending,
    paid,
  };
}
