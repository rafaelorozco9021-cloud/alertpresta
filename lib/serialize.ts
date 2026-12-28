import type { ClientDTO, Frequency, InstallmentDTO, InstallmentStatus } from "./types";
import { dateToISO } from "./date";

interface RawInstallment {
  id: number;
  number: number;
  dueDate: Date;
  amount: unknown;
  status: InstallmentStatus;
  paidAt: Date | null;
  paidAmount: unknown | null;
}

/** Convierte una cuota de Prisma (Decimal) a un DTO serializable. */
export function serializeInstallment(item: RawInstallment): InstallmentDTO {
  return {
    id: item.id,
    number: item.number,
    dueDate: dateToISO(item.dueDate),
    amount: Number(item.amount),
    status: item.status,
    paidAt: item.paidAt ? item.paidAt.toISOString() : null,
    paidAmount: item.paidAmount === null || item.paidAmount === undefined
      ? null
      : Number(item.paidAmount),
  };
}

export function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

export function serializeFrequency(value: string): Frequency {
  return value as Frequency;
}

interface RawClient {
  id: number;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  createdAt: Date;
}

export function serializeClient(client: RawClient, loanCount?: number): ClientDTO {
  return {
    id: client.id,
    firstName: client.firstName,
    lastName: client.lastName,
    dni: client.dni,
    phone: client.phone,
    address: client.address,
    notes: client.notes,
    active: client.active,
    createdAt: client.createdAt.toISOString(),
    ...(loanCount === undefined ? {} : { loanCount }),
  };
}

export function serializeClientPrivate(client: RawClient, loanCount?: number): ClientDTO {
  return serializeClient(client, loanCount);
}
