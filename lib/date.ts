// Utilidades de fecha con zona horaria America/Lima.
//
// Convención: las fechas de calendario (startDate / dueDate) se guardan en
// PostgreSQL con @db.Date y se manejan como "YYYY-MM-DD". Al convertirlas a
// Date usamos medianoche UTC para que los getters UTC devuelvan exactamente
// el día calendario, sin desplazamientos por zona horaria.

export const LIMA_TZ = "America/Lima";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Devuelve año, mes y día actuales en la zona horaria de Lima. */
export function limaParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: LIMA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** Fecha de hoy en Lima como YYYY-MM-DD. */
export function limaTodayISO(now: Date = new Date()): string {
  const { year, month, day } = limaParts(now);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Convierte un YYYY-MM-DD en Date a medianoche UTC (seguro para @db.Date). */
export function isoToUTCDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Toma la parte de fecha (UTC) de una Date almacenada con @db.Date. */
export function dateToISO(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Día calendario de Lima correspondiente a un instante arbitrario (p. ej. paidAt). */
export function limaISOFromInstant(d: Date): string {
  const { year, month, day } = limaParts(d);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = isoToUTCDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return dateToISO(d);
}

/** Suma meses conservando el día, ajustando al último día del mes si hace falta. */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1 + months, 1));
  const targetYear = base.getUTCFullYear();
  const targetMonth = base.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${targetYear}-${pad(targetMonth + 1)}-${pad(day)}`;
}

/** Comprueba que un string YYYY-MM-DD represente una fecha real. */
export function isValidISODate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return dateToISO(isoToUTCDate(iso)) === iso;
}

/** Formatea YYYY-MM-DD como dd/mm/yyyy. */
export function formatDateOnly(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Formatea un instante (p. ej. paidAt) como dd/mm/yyyy en hora de Lima. */
export function formatInstantLima(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return formatDateOnly(limaISOFromInstant(date));
}

/** Diferencia en días calendario entre dos YYYY-MM-DD (to - from). */
export function diffDaysISO(fromISO: string, toISO: string): number {
  const from = isoToUTCDate(fromISO).getTime();
  const to = isoToUTCDate(toISO).getTime();
  return Math.round((to - from) / 86_400_000);
}
