// Envío de WhatsApp vía Evolution API.
//
// Credenciales (nunca se exponen al frontend):
//   EVOLUTION_API_URL     base de la instancia (ej. http://localhost:8080)
//   EVOLUTION_API_KEY     apikey
//   EVOLUTION_INSTANCE    nombre de la instancia
//
// Solo se envían mensajes de texto. No se lanza ninguna excepción hacia quien
// llama: se devuelve { ok, error } para no romper flujos de negocio.

import { formatDateOnly, formatMoney, frequencyLabel } from "./format";
import type { Frequency } from "./types";

export interface WhatsAppResult {
  ok: boolean;
  error?: string;
}

export interface EvolutionConnectionState {
  ok: boolean;
  state: string | null;
  error?: string;
}

function evolutionUrl(): string {
  return (process.env.EVOLUTION_API_URL ?? "").replace(/\/+$/, "");
}

function evolutionKey(): string {
  return process.env.EVOLUTION_API_KEY ?? "";
}

function evolutionInstance(): string {
  return process.env.EVOLUTION_INSTANCE ?? "";
}

/** true si hay URL, apikey e instancia configuradas. */
export function whatsappConfigured(): boolean {
  return Boolean(evolutionUrl() && evolutionKey() && evolutionInstance());
}

/**
 * Normaliza un teléfono a dígitos internacionales sin "+".
 * Quita espacios/guiones/paréntesis; si no trae código de país y es móvil
 * peruano de 9 dígitos, antepone 51. Devuelve null si no hay número válido.
 */
export function normalizePhoneForWhatsApp(
  phone: string | null | undefined,
  defaultCountryCode = "51",
): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 9 && !digits.startsWith(defaultCountryCode)) {
    digits = defaultCountryCode + digits;
  }
  return digits.length >= 8 ? digits : null;
}

/** Consulta el estado de conexión de la instancia en Evolution API. */
export async function evolutionConnectionState(): Promise<EvolutionConnectionState> {
  if (!whatsappConfigured()) {
    return { ok: false, state: null, error: "Evolution API no está configurada." };
  }
  try {
    const res = await fetch(
      `${evolutionUrl()}/instance/connectionState/${encodeURIComponent(evolutionInstance())}`,
      { headers: { apikey: evolutionKey() } },
    );
    const body = (await res.json().catch(() => null)) as
      | { instance?: { state?: string }; state?: string }
      | null;
    const state = body?.instance?.state ?? body?.state ?? null;
    if (!res.ok) {
      return { ok: false, state, error: `HTTP ${res.status}` };
    }
    return { ok: state === "open", state };
  } catch (err) {
    return { ok: false, state: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Envía un mensaje de texto por WhatsApp. Nunca lanza. */
export async function sendWhatsAppText(to: string, text: string): Promise<WhatsAppResult> {
  if (!whatsappConfigured()) {
    return { ok: false, error: "Evolution API no está configurada." };
  }
  const number = normalizePhoneForWhatsApp(to);
  if (!number) {
    return { ok: false, error: "Número de teléfono inválido." };
  }
  try {
    const res = await fetch(
      `${evolutionUrl()}/message/sendText/${encodeURIComponent(evolutionInstance())}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evolutionKey() },
        body: JSON.stringify({ number, text }),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `HTTP ${res.status} ${body.slice(0, 200)}`.trim() };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ---------- Constructores de mensajes ----------

/** Tipo 1: recordatorio el día que vence la cuota. */
export function buildDueTodayMessage(input: {
  clientName: string;
  loanId: number;
  installmentNumber: number;
  installmentAmount: number;
  paidAmount: number;
  balance: number;
}): string {
  const name = input.clientName.trim() || "cliente";
  return [
    `Hola ${name}, recordatorio de pago.`,
    `Hoy vence la cuota N° ${input.installmentNumber} de tu préstamo N° ${input.loanId}.`,
    `Recuerda cancelar ${formatMoney(input.installmentAmount)} hoy.`,
    `Ya has pagado ${formatMoney(input.paidAmount)}; te falta pagar ${formatMoney(input.balance)}.`,
  ].join("\n");
}

/** Tipo 2: pago atrasado, con días de atraso. */
export function buildOverdueMessage(input: {
  clientName: string;
  loanId: number;
  installmentNumber: number;
  installmentAmount: number;
  dueDate: string;
  daysLate: number;
  paidAmount: number;
  balance: number;
}): string {
  const name = input.clientName.trim() || "cliente";
  const dias = input.daysLate === 1 ? "1 día" : `${input.daysLate} días`;
  return [
    `Hola ${name}, tu pago está atrasado.`,
    `La cuota N° ${input.installmentNumber} de tu préstamo N° ${input.loanId} (${formatMoney(input.installmentAmount)}) venció el ${formatDateOnly(input.dueDate)} y tienes ${dias} de atraso.`,
    `Ya has pagado ${formatMoney(input.paidAmount)}; te falta pagar ${formatMoney(input.balance)}.`,
    `Por favor, realiza tu pago lo antes posible.`,
  ].join("\n");
}

/** Préstamo anterior sin pagar: no se permite un nuevo crédito. */
export function buildPreviousLoanUnpaidMessage(input: {
  clientName: string;
  balance: number;
}): string {
  const name = input.clientName.trim() || "cliente";
  return [
    `Hola ${name}, no se puede crear un nuevo crédito.`,
    `Pague el préstamo anterior; te falta pagar ${formatMoney(input.balance)}.`,
    `Una vez cancelado por completo podrás adquirir otro crédito.`,
  ].join("\n");
}

/** Envía aviso a WhatsApp cuando se intenta crear un crédito con el anterior impago. */
export async function notifyPreviousLoanUnpaid(
  phone: string | null | undefined,
  input: { clientName: string; balance: number },
): Promise<WhatsAppResult | null> {
  if (!phone) return null;
  return sendWhatsAppText(phone, buildPreviousLoanUnpaidMessage(input));
}

/** Tipo 3: datos del préstamo recién creado. */
export function buildLoanCreatedMessage(input: {
  clientName: string;
  loanId: number;
  principal: number;
  totalAmount: number;
  installmentAmount: number;
  installmentsCount: number;
  frequency: Frequency;
  firstDueDate: string;
}): string {
  const name = input.clientName.trim() || "cliente";
  return [
    `Hola ${name}, se registró tu préstamo N° ${input.loanId}.`,
    `Prestado: ${formatMoney(input.principal)}.`,
    `Con intereses, total a pagar: ${formatMoney(input.totalAmount)}.`,
    `Cuotas: ${input.installmentsCount} de ${formatMoney(input.installmentAmount)} (${frequencyLabel(input.frequency)}) para cancelar.`,
    `Primera cuota vence: ${formatDateOnly(input.firstDueDate)}.`,
  ].join("\n");
}

/** Envía a WhatsApp los datos del préstamo recién creado (si el cliente tiene teléfono). */
export async function notifyLoanCreated(input: {
  phone: string | null | undefined;
  clientName: string;
  loanId: number;
  principal: number;
  totalAmount: number;
  installmentAmount: number;
  installmentsCount: number;
  frequency: Frequency;
  firstDueDate: string;
}): Promise<WhatsAppResult | null> {
  if (!input.phone) return null;
  const message = buildLoanCreatedMessage({
    clientName: input.clientName,
    loanId: input.loanId,
    principal: input.principal,
    totalAmount: input.totalAmount,
    installmentAmount: input.installmentAmount,
    installmentsCount: input.installmentsCount,
    frequency: input.frequency,
    firstDueDate: input.firstDueDate,
  });
  return sendWhatsAppText(input.phone, message);
}
