import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Ingresa el usuario"),
  password: z.string().min(1, "Ingresa la contraseña"),
});

/** Texto opcional: convierte "" en null. */
const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      return trimmed === "" ? null : trimmed;
    },
    z.string().max(max).nullable().optional(),
  );

export const clientCreateSchema = z.object({
  firstName: z.string().trim().min(1, "Los nombres son obligatorios").max(80),
  lastName: z.string().trim().min(1, "Los apellidos son obligatorios").max(80),
  dni: z
    .string()
    .trim()
    .regex(/^\d{8}$/, "El DNI debe tener exactamente 8 dígitos"),
  phone: optionalText(30),
  address: optionalText(300),
  notes: optionalText(500),
});

export const clientUpdateSchema = clientCreateSchema.partial().extend({
  active: z.boolean().optional(),
});

export const settingsSchema = z.object({
  interestPercent: z.coerce
    .number()
    .min(0, "El interés no puede ser negativo")
    .max(1000, "El interés es demasiado alto"),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  installmentAmount: z.coerce
    .number()
    .positive("El monto de la cuota debe ser mayor a 0")
    .max(1_000_000_000),
});

export const loanCreateSchema = z.object({
  clientId: z.coerce.number().int().positive("Cliente inválido"),
  principal: z.coerce
    .number()
    .positive("El capital debe ser mayor a 0")
    .max(1_000_000_000),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de inicio debe ser YYYY-MM-DD"),
});

export const renewLoanSchema = z.object({
  principal: z.coerce
    .number()
    .positive("El capital debe ser mayor a 0")
    .max(1_000_000_000),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de inicio debe ser YYYY-MM-DD")
    .optional(),
});

export type ClientCreateInput = z.infer<typeof clientCreateSchema>;
export type ClientUpdateInput = z.infer<typeof clientUpdateSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;
export type LoanCreateInput = z.infer<typeof loanCreateSchema>;
export type RenewLoanInput = z.infer<typeof renewLoanSchema>;
