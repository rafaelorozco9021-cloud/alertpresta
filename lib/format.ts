// Formateo regional para Perú (PEN, es-PE).

const moneyFormatter = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

/** S/ 1,500.00 */
export function formatMoney(value: number | null | undefined): string {
  return moneyFormatter.format(Number(value ?? 0));
}

export { formatDateOnly, formatInstantLima } from "./date";

export const FREQUENCY_LABELS: Record<string, string> = {
  DAILY: "Diaria",
  WEEKLY: "Semanal",
  MONTHLY: "Mensual",
};

export function frequencyLabel(value: string): string {
  return FREQUENCY_LABELS[value] ?? value;
}

export function fullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}
