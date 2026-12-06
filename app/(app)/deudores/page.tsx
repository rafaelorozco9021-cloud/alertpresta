"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import {
  formatDateOnly,
  formatInstantLima,
  formatMoney,
  frequencyLabel,
  fullName,
} from "@/lib/format";
import type {
  DebtorDetail,
  DebtorLoan,
  DebtorRow,
} from "@/lib/types";
import { limaTodayISO } from "@/lib/date";
import Modal from "@/components/ui/Modal";
import ConfirmModal from "@/components/ui/ConfirmModal";
import Progress from "@/components/ui/Progress";
import { Toast, useToast } from "@/components/ui/Toast";

type Filter = "all" | "overdue" | "ontime";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "overdue", label: "Con atrasos" },
  { key: "ontime", label: "Al día" },
];

interface PayTarget {
  id: number;
  number: number;
  amount: number;
}

interface UndoTarget {
  id: number;
  number: number;
}

interface RenewTarget {
  id: number;
  balance: number;
}

export default function DeudoresPage() {
  const [rows, setRows] = useState<DebtorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const { toast, show, clear } = useToast();

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<DebtorDetail | null>(null);

  const [payTarget, setPayTarget] = useState<PayTarget | null>(null);
  const [undoTarget, setUndoTarget] = useState<UndoTarget | null>(null);
  const [renewTarget, setRenewTarget] = useState<RenewTarget | null>(null);
  const [renewPrincipal, setRenewPrincipal] = useState("");
  const [renewStartDate, setRenewStartDate] = useState(limaTodayISO());
  const [processing, setProcessing] = useState(false);

  const load = useCallback(async (query: string, currentFilter: Filter) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DebtorRow[]>(
        `/api/debtors?search=${encodeURIComponent(query)}&filter=${currentFilter}`,
      );
      setRows(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los deudores.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(search, filter), 300);
    return () => clearTimeout(timer);
  }, [search, filter, load]);

  const refreshDetail = useCallback(async (clientId: number) => {
    const data = await apiFetch<DebtorDetail>(`/api/debtors/${clientId}`);
    setDetail(data);
  }, []);

  async function openDetail(clientId: number) {
    setDetailOpen(true);
    setDetail(null);
    setDetailLoading(true);
    try {
      await refreshDetail(clientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el cliente.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handlePay() {
    if (!payTarget || !detail) return;
    setProcessing(true);
    try {
      await apiFetch(`/api/installments/${payTarget.id}/pay`, { method: "POST" });
      const clientId = detail.client.id;
      setPayTarget(null);
      await Promise.all([refreshDetail(clientId), load(search, filter)]);
      show("Pago registrado correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
      setPayTarget(null);
    } finally {
      setProcessing(false);
    }
  }

  async function handleUndo() {
    if (!undoTarget || !detail) return;
    setProcessing(true);
    try {
      await apiFetch(`/api/installments/${undoTarget.id}/undo-pay`, {
        method: "POST",
      });
      const clientId = detail.client.id;
      setUndoTarget(null);
      await Promise.all([refreshDetail(clientId), load(search, filter)]);
      show("Pago deshecho. La cuota volvió a pendiente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo deshacer el pago.");
      setUndoTarget(null);
    } finally {
      setProcessing(false);
    }
  }

  function openRenew(loanId: number, balance: number) {
    setRenewTarget({ id: loanId, balance });
    setRenewPrincipal("");
    setRenewStartDate(limaTodayISO());
  }

  async function handleRenew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renewTarget || !detail) return;
    const principal = Number(renewPrincipal);
    if (!Number.isFinite(principal) || principal <= 0) {
      setError("Verifica el capital del nuevo crédito.");
      return;
    }
    setProcessing(true);
    try {
      await apiFetch(`/api/loans/${renewTarget.id}/renew`, {
        method: "POST",
        body: JSON.stringify({ principal, startDate: renewStartDate }),
      });
      const clientId = detail.client.id;
      setRenewTarget(null);
      await Promise.all([refreshDetail(clientId), load(search, filter)]);
      show("Préstamo renovado: crédito anterior saldado y nuevo crédito creado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo renovar el préstamo.");
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
            Cobranza
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
            Deudores
          </h1>
        </div>
        <span className="badge bg-gold/10 text-gold">{rows.length} con deuda</span>
      </header>

      <div className="card space-y-4 p-4">
        <div className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-warm">
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.2-3.2" />
            </svg>
          </span>
          <input
            type="search"
            className="input pl-10"
            placeholder="Buscar por nombre o DNI…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === item.key
                  ? "bg-gold/15 text-gold ring-1 ring-gold/40"
                  : "border border-white/10 text-warm hover:border-gold/30 hover:text-bone"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card p-4">
              <div className="skeleton h-4 w-32" />
              <div className="skeleton mt-3 h-7 w-24" />
              <div className="skeleton mt-3 h-3 w-40" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="card px-4 py-16 text-center">
          <p className="font-display text-lg text-bone">Sin deudores</p>
          <p className="mt-1 text-sm text-warm">
            {search || filter !== "all"
              ? "No hay clientes que coincidan con el filtro."
              : "No hay clientes con deuda pendiente."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <button
              key={row.client.id}
              type="button"
              onClick={() => openDetail(row.client.id)}
              className="card card-hover group flex flex-col p-4 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg text-bone">
                    {fullName(row.client.firstName, row.client.lastName)}
                  </p>
                  <p className="font-mono text-[11px] text-warm">
                    DNI {row.client.dni}
                  </p>
                </div>
                {row.overdueCount > 0 ? (
                  <span className="badge shrink-0 bg-bad/15 text-bad">
                    {row.overdueCount}{" "}
                    {row.overdueCount === 1 ? "atraso" : "atrasos"}
                  </span>
                ) : (
                  <span className="badge shrink-0 bg-ok/10 text-ok">Al día</span>
                )}
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-warm">
                    Saldo pendiente
                  </p>
                  <p className="font-display text-xl font-semibold text-gold">
                    {formatMoney(row.balance)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-warm">
                    Próximo pago
                  </p>
                  <p
                    className={`text-sm font-medium ${
                      row.overdueCount > 0 ? "text-bad" : "text-bone"
                    }`}
                  >
                    {row.nextDue ? formatDateOnly(row.nextDue) : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2 text-[11px] text-warm">
                <span>
                  {row.loansCount}{" "}
                  {row.loansCount === 1 ? "préstamo activo" : "préstamos activos"}
                </span>
                <span className="font-semibold text-gold/80 transition group-hover:text-gold">
                  Ver cobranza →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Modal de cobranza */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={
          detail
            ? fullName(detail.client.firstName, detail.client.lastName)
            : "Cobranza"
        }
        subtitle="Detalle del cliente y sus cuotas"
        size="xl"
      >
        {detailLoading || !detail ? (
          <div className="space-y-3">
            <div className="skeleton h-16 w-full" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-40 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Datos del cliente */}
            <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-mono text-xs text-warm">
                    DNI {detail.client.dni}
                  </p>
                  {detail.client.address ? (
                    <p className="text-sm text-bone/90">{detail.client.address}</p>
                  ) : null}
                  {detail.client.notes ? (
                    <p className="text-xs text-warm">{detail.client.notes}</p>
                  ) : null}
                </div>
                {!detail.client.phone ? (
                  <span className="badge bg-white/5 text-warm">Sin teléfono</span>
                ) : null}
              </div>
            </div>

            {/* Resumen general */}
            <div>
              <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <SummaryStat label="Capital" value={formatMoney(detail.totals.principal)} />
                <SummaryStat label="Interés" value={formatMoney(detail.totals.interest)} />
                <SummaryStat label="Total" value={formatMoney(detail.totals.total)} />
                <SummaryStat label="Pagado" value={formatMoney(detail.totals.paid)} tone="green" />
              </div>
              <div className="rounded-2xl border border-gold/20 bg-gold/[0.04] p-4">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-warm">
                      Saldo restante
                    </p>
                    <p className="font-display text-2xl font-semibold text-gold">
                      {formatMoney(detail.totals.balance)}
                    </p>
                  </div>
                  {detail.totals.overdueCount > 0 ? (
                    <span className="badge bg-bad/15 text-bad">
                      {detail.totals.overdueCount} cuota(s) atrasada(s) ·{" "}
                      {formatMoney(detail.totals.overdueAmount)}
                    </span>
                  ) : (
                    <span className="badge bg-ok/10 text-ok">Sin atrasos</span>
                  )}
                </div>
                <div className="mt-3">
                  <Progress value={detail.totals.paid} total={detail.totals.total} />
                </div>
              </div>
            </div>

            {detail.loans.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ok/30 bg-ok/5 px-4 py-8 text-center text-sm text-ok">
                Este cliente no tiene deuda pendiente.
              </p>
            ) : (
              detail.loans.map((loan) => (
                <LoanBlock
                  key={loan.id}
                  loan={loan}
                  onPay={(id, number, amount) => setPayTarget({ id, number, amount })}
                  onUndo={(id, number) => setUndoTarget({ id, number })}
                  onRenew={(id, balance) => openRenew(id, balance)}
                />
              ))
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={renewTarget !== null}
        onClose={() => setRenewTarget(null)}
        title="Renovar préstamo"
        subtitle="Se salda todo lo que resta del crédito anterior de un solo golpe y se crea un nuevo crédito."
        size="md"
      >
        <form onSubmit={handleRenew} className="space-y-4">
          {renewTarget ? (
            <p className="rounded-xl border border-gold/20 bg-gold/[0.05] px-4 py-2.5 text-sm text-warm">
              Se cancelará el saldo pendiente de{" "}
              <span className="font-semibold text-gold">{formatMoney(renewTarget.balance)}</span> y
              se creará un nuevo crédito. Se suma 20% de interés al prestado; cuota diaria 5% del
              capital sin interés.
            </p>
          ) : null}
          <div>
            <label className="label" htmlFor="renewPrincipal">
              Capital del nuevo crédito (S/)
            </label>
            <input
              id="renewPrincipal"
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={renewPrincipal}
              onChange={(event) => setRenewPrincipal(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="renewStartDate">
              Fecha de inicio del nuevo crédito
            </label>
            <input
              id="renewStartDate"
              className="input"
              type="date"
              value={renewStartDate}
              onChange={(event) => setRenewStartDate(event.target.value)}
              required
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              className="btn btn-ghost w-full sm:w-auto"
              onClick={() => setRenewTarget(null)}
              disabled={processing}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-gold w-full sm:w-auto" disabled={processing}>
              {processing ? "Renovando…" : "Renovar"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={payTarget !== null}
        title="Confirmar pago"
        message={
          payTarget
            ? `¿Confirmar pago de ${formatMoney(payTarget.amount)} de la cuota ${payTarget.number}?`
            : ""
        }
        confirmText="Registrar pago"
        loading={processing}
        onConfirm={handlePay}
        onClose={() => setPayTarget(null)}
      />

      <ConfirmModal
        open={undoTarget !== null}
        title="Deshacer pago"
        message={
          undoTarget
            ? `¿Deshacer el último pago de la cuota ${undoTarget.number}? La cuota volverá a estar pendiente.`
            : ""
        }
        confirmText="Deshacer pago"
        danger
        loading={processing}
        onConfirm={handleUndo}
        onClose={() => setUndoTarget(null)}
      />

      <Toast toast={toast} onClose={clear} />
    </div>
  );
}

function SummaryStat({
  label,
  value,
  tone = "bone",
}: {
  label: string;
  value: string;
  tone?: "bone" | "green" | "gold";
}) {
  const toneClass =
    tone === "green" ? "text-ok" : tone === "gold" ? "text-gold" : "text-bone";
  return (
    <div className="rounded-xl bg-white/[0.03] px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-wider text-warm">{label}</p>
      <p className={`text-sm font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

function LoanBlock({
  loan,
  onPay,
  onUndo,
  onRenew,
}: {
  loan: DebtorLoan;
  onPay: (id: number, number: number, amount: number) => void;
  onUndo: (id: number, number: number) => void;
  onRenew: (id: number, balance: number) => void;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-black/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg text-bone">Préstamo #{loan.id}</p>
          <p className="text-[11px] text-warm">
            {frequencyLabel(loan.frequency)} · cuota de{" "}
            {formatMoney(loan.installmentAmount)} · inicio{" "}
            {formatDateOnly(loan.startDate)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-wider text-warm">Saldo</p>
          <p className="text-sm font-semibold text-gold">{formatMoney(loan.summary.balance)}</p>
          <button
            type="button"
            onClick={() => onRenew(loan.id, loan.summary.balance)}
            className="btn btn-gold mt-2 px-3 py-1.5 text-xs"
          >
            Renovar
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <SummaryStat label="Capital" value={formatMoney(loan.principal)} />
        <SummaryStat label="Interés" value={formatMoney(loan.interestAmount)} />
        <SummaryStat label="Pagado" value={formatMoney(loan.summary.paidAmount)} tone="green" />
        <SummaryStat
          label="Cuotas"
          value={`${loan.summary.paidCount}/${loan.summary.totalCount}`}
        />
      </div>

      <div className="mt-3">
        <Progress value={loan.summary.paidAmount} total={loan.totalAmount} />
      </div>

      {/* Cuotas por cobrar */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-warm">
            Cuotas por cobrar
          </h4>
          {loan.summary.overdueCount > 0 ? (
            <span className="badge bg-bad/10 text-bad">
              {loan.summary.overdueCount} en atraso
            </span>
          ) : null}
        </div>

        {loan.pending.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-warm">
            Sin cuotas pendientes en este préstamo.
          </p>
        ) : (
          <div className="space-y-2">
            {loan.pending.map((inst) =>
              inst.overdue ? (
                // Cuota vencida y no pagada: botón ROJO habilitado. Se acumulan.
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => onPay(inst.id, inst.number, inst.amount)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-bad/50 bg-bad/10 px-4 py-3 text-left text-sm text-bad transition hover:bg-bad/20"
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-bad" />
                    <span>
                      <span className="font-semibold">Pago atrasado</span>
                      <span className="block text-[11px] text-bad/80">
                        Cuota {inst.number} · venció {formatDateOnly(inst.dueDate)} ·{" "}
                        {inst.daysLate} {inst.daysLate === 1 ? "día" : "días"} de atraso
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{formatMoney(inst.amount)}</span>
                </button>
              ) : inst.dueToday ? (
                // Cuota que vence HOY: botón VERDE habilitado.
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => onPay(inst.id, inst.number, inst.amount)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-ok/50 bg-ok/15 px-4 py-3 text-left text-sm text-ok transition hover:bg-ok/25"
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-ok" />
                    <span>
                      <span className="font-semibold">Cobrar hoy</span>
                      <span className="block text-[11px] text-ok/80">
                        Cuota {inst.number} · vence {formatDateOnly(inst.dueDate)}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{formatMoney(inst.amount)}</span>
                </button>
              ) : (
                // Cuota futura: botón VERDE deshabilitado.
                <button
                  key={inst.id}
                  type="button"
                  disabled
                  className="flex w-full cursor-not-allowed items-center justify-between gap-3 rounded-xl border border-ok/25 bg-ok/[0.06] px-4 py-3 text-left text-sm text-ok/60"
                >
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-ok/50" />
                    <span>
                      <span className="font-semibold">Cuota futura</span>
                      <span className="block text-[11px] text-ok/50">
                        Cuota {inst.number} · vence {formatDateOnly(inst.dueDate)}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{formatMoney(inst.amount)}</span>
                </button>
              ),
            )}
          </div>
        )}
      </div>

      {/* Pagos al día / historial */}
      <div className="mt-5">
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-warm">
          Pagos al día
        </h4>

        {loan.paid.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-xs text-warm">
            Aún no hay pagos registrados.
          </p>
        ) : (
          <div className="space-y-2">
            {loan.paid.map((inst) => (
              <div
                key={inst.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-ok/20 bg-ok/[0.05] px-3 py-2.5"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <svg
                    className="mt-0.5 shrink-0 text-ok"
                    width={16}
                    height={16}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m5 12 4.5 4.5L19 7" />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-sm text-bone">
                      Cuota {inst.number} ·{" "}
                      <span className="font-semibold text-ok">
                        {formatMoney(inst.paidAmount ?? inst.amount)}
                      </span>
                      {inst.late ? (
                        <span className="ml-2 rounded-full bg-bad/15 px-2 py-0.5 text-[10px] font-semibold text-bad">
                          pagada con atraso
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-warm">
                      Venció {formatDateOnly(inst.dueDate)}
                      {inst.paidAt
                        ? ` · pagada el ${formatInstantLima(inst.paidAt)}`
                        : ""}
                    </p>
                  </div>
                </div>

                {loan.lastPaidId === inst.id ? (
                  <button
                    type="button"
                    onClick={() => onUndo(inst.id, inst.number)}
                    className="btn btn-ghost shrink-0 px-2.5 py-1 text-[11px]"
                    title="Deshacer el último pago"
                  >
                    Deshacer
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
