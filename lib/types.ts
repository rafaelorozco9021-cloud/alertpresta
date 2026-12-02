// Tipos compartidos entre servidor y cliente (sin dependencias de runtime).

export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY";
export type LoanStatus = "ACTIVE" | "PAID";
export type InstallmentStatus = "PENDING" | "PAID";

export interface ClientDTO {
  id: number;
  firstName: string;
  lastName: string;
  dni: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  loanCount?: number;
}

export interface SettingsDTO {
  interestPercent: number;
  frequency: Frequency;
  installmentAmount: number;
}

export interface InstallmentDTO {
  id: number;
  number: number;
  /** Fecha de vencimiento en formato YYYY-MM-DD (día calendario de Lima). */
  dueDate: string;
  amount: number;
  status: InstallmentStatus;
  /** Instante ISO del pago real (UTC). */
  paidAt: string | null;
  paidAmount: number | null;
}

export interface PendingInstallment extends InstallmentDTO {
  overdue: boolean;
  dueToday: boolean;
  daysLate: number;
}

export interface PaidInstallment extends InstallmentDTO {
  /** true si se pagó un día calendario posterior al vencimiento. */
  late: boolean;
}

export interface InstallmentSummary {
  paidAmount: number;
  balance: number;
  paidCount: number;
  totalCount: number;
  overdueCount: number;
  overdueAmount: number;
  pending: PendingInstallment[];
  paid: PaidInstallment[];
}

export interface LoanDTO {
  id: number;
  clientId: number;
  principal: number;
  interestPercent: number;
  interestAmount: number;
  totalAmount: number;
  frequency: Frequency;
  installmentAmount: number;
  installmentsCount: number;
  startDate: string;
  status: LoanStatus;
  createdAt: string;
  client: ClientDTO;
  summary: InstallmentSummary;
  nextDue: string | null;
  installments?: InstallmentDTO[];
}

export interface DebtorRow {
  client: ClientDTO;
  balance: number;
  nextDue: string | null;
  overdueCount: number;
  overdueAmount: number;
  loansCount: number;
}

export interface DebtorLoan extends LoanDTO {
  summary: InstallmentSummary;
  pending: PendingInstallment[];
  paid: PaidInstallment[];
  /** id de la cuota pagada más reciente (única que puede deshacerse). */
  lastPaidId: number | null;
}

export interface DebtorTotals {
  principal: number;
  interest: number;
  total: number;
  paid: number;
  balance: number;
  overdueCount: number;
  overdueAmount: number;
}

export interface DebtorDetail {
  client: ClientDTO;
  totals: DebtorTotals;
  loans: DebtorLoan[];
}

export interface DashboardInstallmentRow {
  id: number;
  number: number;
  dueDate: string;
  amount: number;
  daysLate: number;
  loanId: number;
  clientId: number;
  clientName: string;
  dni: string;
}

export interface DashboardDTO {
  totalPrestado: number;
  totalPorCobrar: number;
  totalCobrado: number;
  clientesConDeuda: number;
  cuotasAtrasadas: number;
  montoAtrasado: number;
  cuotasVencenHoy: number;
  montoVenceHoy: number;
  cobrosDeHoy: DashboardInstallmentRow[];
  pagosAtrasados: DashboardInstallmentRow[];
}
