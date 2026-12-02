"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import {
  formatDateOnly,
  formatInstantLima,
  formatMoney,
  frequencyLabel,
  fullName,
} from "@/lib/format";
import { buildSchedule } from "@/lib/loan";
import { limaTodayISO } from "@/lib/date";
import type {
  ClientDTO,
  Frequency,
  LoanDTO,
  SettingsDTO,
} from "@/lib/types";
import Modal from "@/components/ui/Modal";
import Progress from "@/components/ui/Progress";
import { Toast, useToast } from "@/components/ui/Toast";

interface LoanForm {
  clientId: string;
  principal: string;
  interestPercent: string;
  frequency: Frequency;
  installmentAmount: string;
  startDate: string;
}

const FALLBACK_SETTINGS: SettingsDTO = {
  interestPercent: 10,
  frequency: "WEEKLY",
  installmentAmount: 50,
};

export default function PrestamosPage() {
  const [loans, setLoans] = useState<LoanDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast, show, clear } = useToast();

  const [newOpen, setNewOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [clients, setClients] = useState<ClientDTO[]>([]);
  const [form, setForm] = useState<LoanForm>({
    clientId: "",
    principal: "",
    interestPercent: String(FALLBACK_SETTINGS.interestPercent),
    frequency: FALLBACK_SETTINGS.frequency,
    installmentAmount: String(FALLBACK_SETTINGS.installmentAmount),
    startDate: limaTodayISO(),
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<LoanDTO | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<LoanDTO[]>("/api/loans");
      setLoans(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los préstamos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function openNew() {
    setNewOpen(true);
    setPreparing(true);
    setFormError(null);
    try {
      const [settings, activeClients] = await Promise.all([
        apiFetch<SettingsDTO>("/api/settings").catch(() => FALLBACK_SETTINGS),
        apiFetch<ClientDTO[]>("/api/clients?active=1"),
      ]);
      setClients(activeClients);
      setForm({
        clientId: "",
        principal: "",
        interestPercent: String(settings.interestPercent),
        frequency: settings.frequency,
        installmentAmount: String(settings.installmentAmount),
        startDate: limaTodayISO(),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudieron cargar los datos.");
    } finally {
      setPreparing(false);
    }
  }

  const preview = useMemo(() => {
    const principal = Number(form.principal);
    const installmentAmount = Number(form.installmentAmount);
    const interestPercent = Number(form.interestPercent);

    if (!form.startDate) return null;
    if (!Number.isFinite(principal) || principal <= 0) return null;
    if (!Number.isFinite(installmentAmount) || installmentAmount <= 0) return null;

    try {
      return buildSchedule({
        principal,
        interestPercent: Number.isFinite(interestPercent) ? interestPercent : 0,
        installmentAmount,
        frequency: form.frequency,
        startDate: form.startDate,
      });
    } catch {
      return null;
    }
  }, [form]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!form.clientId) {
      setFormError("Selecciona un cliente.");
      return;
    }
    if (!preview) {
      setFormError("Verifica el capital, el interés y el monto de la cuota.");
      return;
    }

    setSaving(true);
    try {
      await apiFetch<LoanDTO>("/api/loans", {
        method: "POST",
        body: JSON.stringify({
          clientId: Number(form.clientId),
          principal: Number(form.principal),
          interestPercent: Number(form.interestPercent),
          frequency: form.frequency,
          installmentAmount: Number(form.installmentAmount),
          startDate: form.startDate,
        }),
      });
      show("Préstamo creado y cronograma generado.");
      setNewOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo crear el préstamo.");
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    setDetailOpen(true);
    setDetail(null);
    setDetailLoading(true);
    try {
      const data = await apiFetch<LoanDTO>(`/api/loans/${id}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el préstamo.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
            Capital
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
            Préstamos
          </h1>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="btn btn-gold w-full sm:w-auto"
        >
          + Nuevo préstamo
        </button>
      </header>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {error}
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="border-b border-white/10 bg-white/[0.02]">
              <tr>
                <th className="th">Cliente</th>
                <th className="th">Capital</th>
                <th className="th">Total</th>
                <th className="th">Pagado</th>
                <th className="th">Saldo</th>
                <th className="th">Cuotas</th>
                <th className="th">Próxima</th>
                <th className="th">Estado</th>
                <th className="th text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index} className="border-b border-white/5 last:border-0">
                    <td className="td" colSpan={9}>
                      <div className="skeleton h-6 w-full" />
                    </td>
                  </tr>
                ))
              ) : loans.length === 0 ? (
                <tr>
                  <td className="td py-12 text-center text-warm" colSpan={9}>
                    Aún no hay préstamos registrados.
                  </td>
                </tr>
              ) : (
                loans.map((loan) => (
                  <tr
                    key={loan.id}
                    className="border-b border-white/5 transition last:border-0 hover:bg-white/[0.02]"
                  >
                    <td className="td">
                      <p className="font-medium text-bone">
                        {fullName(loan.client.firstName, loan.client.lastName)}
                      </p>
                      <p className="font-mono text-[11px] text-warm">
                        DNI {loan.client.dni} · {frequencyLabel(loan.frequency)}
                      </p>
                    </td>
                    <td className="td">{formatMoney(loan.principal)}</td>
                    <td className="td">{formatMoney(loan.totalAmount)}</td>
                    <td className="td text-ok">{formatMoney(loan.summary.paidAmount)}</td>
                    <td className="td font-semibold text-gold">
                      {formatMoney(loan.summary.balance)}
                    </td>
                    <td className="td">
                      {loan.summary.paidCount}/{loan.summary.totalCount}
                    </td>
                    <td className="td text-xs">
                      {loan.nextDue ? formatDateOnly(loan.nextDue) : "—"}
                    </td>
                    <td className="td">
                      {loan.status === "ACTIVE" ? (
                        <span className="badge bg-gold/10 text-gold">Activo</span>
                      ) : (
                        <span className="badge bg-ok/10 text-ok">Pagado</span>
                      )}
                    </td>
                    <td className="td">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="btn btn-ghost px-3 py-1.5 text-xs"
                          onClick={() => openDetail(loan.id)}
                        >
                          Ver cuotas
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </div>

        <div className="space-y-3 p-3 md:hidden">
          {loading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
                <div className="skeleton h-5 w-40" />
                <div className="skeleton mt-2 h-3 w-28" />
                <div className="skeleton mt-4 h-16 w-full" />
              </div>
            ))
          ) : loans.length === 0 ? (
            <p className="px-2 py-10 text-center text-sm text-warm">
              Aún no hay préstamos registrados.
            </p>
          ) : (
            loans.map((loan) => (
              <div
                key={loan.id}
                className="rounded-2xl border border-white/10 bg-white/[0.02] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg text-bone">
                      {fullName(loan.client.firstName, loan.client.lastName)}
                    </p>
                    <p className="font-mono text-[11px] text-warm">
                      DNI {loan.client.dni} · {frequencyLabel(loan.frequency)}
                    </p>
                  </div>
                  {loan.status === "ACTIVE" ? (
                    <span className="badge shrink-0 bg-gold/10 text-gold">Activo</span>
                  ) : (
                    <span className="badge shrink-0 bg-ok/10 text-ok">Pagado</span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-warm">Capital</p>
                    <p className="font-semibold text-bone">{formatMoney(loan.principal)}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-warm">Total</p>
                    <p className="font-semibold text-bone">{formatMoney(loan.totalAmount)}</p>
                  </div>
                  <div className="rounded-xl bg-white/[0.03] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-warm">Pagado</p>
                    <p className="font-semibold text-ok">
                      {formatMoney(loan.summary.paidAmount)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gold/20 bg-gold/[0.06] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-warm">Saldo</p>
                    <p className="font-semibold text-gold">
                      {formatMoney(loan.summary.balance)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-warm">
                  <span>
                    Cuotas {loan.summary.paidCount}/{loan.summary.totalCount}
                  </span>
                  <span>
                    Próxima:{" "}
                    <span className="text-bone/90">
                      {loan.nextDue ? formatDateOnly(loan.nextDue) : "—"}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost mt-3 w-full px-3 py-2 text-xs"
                  onClick={() => openDetail(loan.id)}
                >
                  Ver cuotas
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Nuevo préstamo */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Nuevo préstamo"
        subtitle="Los valores se precargan desde Configuración; puedes ajustarlos."
        size="xl"
      >
        {preparing ? (
          <div className="space-y-3">
            <div className="skeleton h-10 w-full" />
            <div className="skeleton h-10 w-full" />
            <div className="skeleton h-40 w-full" />
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-5">
            <div>
              <label className="label" htmlFor="clientId">
                Cliente
              </label>
              <select
                id="clientId"
                className="input"
                value={form.clientId}
                onChange={(event) => setForm({ ...form, clientId: event.target.value })}
                required
              >
                <option value="">Selecciona un cliente…</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {fullName(client.firstName, client.lastName)} — DNI {client.dni}
                  </option>
                ))}
              </select>
              {clients.length === 0 ? (
                <p className="mt-2 text-xs text-warm">
                  No hay clientes activos. Crea o reactiva uno en la sección Clientes.
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="principal">
                  Capital prestado (S/)
                </label>
                <input
                  id="principal"
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.principal}
                  onChange={(event) => setForm({ ...form, principal: event.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="interestPercent">
                  Interés (%)
                </label>
                <input
                  id="interestPercent"
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.interestPercent}
                  onChange={(event) =>
                    setForm({ ...form, interestPercent: event.target.value })
                  }
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="frequency">
                  Frecuencia de cobro
                </label>
                <select
                  id="frequency"
                  className="input"
                  value={form.frequency}
                  onChange={(event) =>
                    setForm({ ...form, frequency: event.target.value as Frequency })
                  }
                >
                  <option value="DAILY">Diaria</option>
                  <option value="WEEKLY">Semanal</option>
                  <option value="MONTHLY">Mensual</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="installmentAmount">
                  Monto de la cuota (S/)
                </label>
                <input
                  id="installmentAmount"
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.installmentAmount}
                  onChange={(event) =>
                    setForm({ ...form, installmentAmount: event.target.value })
                  }
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="startDate">
                  Fecha de inicio
                </label>
                <input
                  id="startDate"
                  className="input"
                  type="date"
                  value={form.startDate}
                  onChange={(event) => setForm({ ...form, startDate: event.target.value })}
                  required
                />
              </div>
            </div>

            {/* Vista previa del cronograma antes de confirmar */}
            <div className="rounded-2xl border border-gold/15 bg-black/30 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-lg text-bone">Vista previa</h3>
                <span className="badge bg-gold/10 text-gold">
                  {preview ? `${preview.installmentsCount} cuotas` : "—"}
                </span>
              </div>

              {preview ? (
                <>
                  <div className="mb-3 grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-xl bg-white/[0.03] px-2 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-warm">Interés</p>
                      <p className="text-sm font-semibold text-bone">
                        {formatMoney(preview.interestAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] px-2 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-warm">
                        Total a pagar
                      </p>
                      <p className="text-sm font-semibold text-gold">
                        {formatMoney(preview.totalAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] px-2 py-2">
                      <p className="text-[10px] uppercase tracking-wider text-warm">Cuotas</p>
                      <p className="text-sm font-semibold text-bone">
                        {preview.installmentsCount}
                      </p>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-white/5">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-ink-card text-[10px] uppercase tracking-wider text-warm">
                        <tr>
                          <th className="px-3 py-2 text-left">N°</th>
                          <th className="px-3 py-2 text-left">Vence</th>
                          <th className="px-3 py-2 text-right">Monto</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.installments.map((item) => (
                          <tr key={item.number} className="border-t border-white/5">
                            <td className="px-3 py-2 text-warm">{item.number}</td>
                            <td className="px-3 py-2 text-bone/90">
                              {formatDateOnly(item.dueDate)}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-bone">
                              {formatMoney(item.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-warm">
                  Ingresa un capital y un monto de cuota válidos para ver el cronograma.
                </p>
              )}
            </div>

            {formError ? (
              <p className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
                {formError}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <button
                type="button"
                className="btn btn-ghost w-full sm:w-auto"
                onClick={() => setNewOpen(false)}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-gold w-full sm:w-auto"
                disabled={saving || !preview || !form.clientId}
              >
                {saving ? "Generando…" : "Confirmar préstamo"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detalle del préstamo */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title="Detalle del préstamo"
        subtitle={detail ? `Préstamo #${detail.id}` : undefined}
        size="lg"
      >
        {detailLoading || !detail ? (
          <div className="space-y-3">
            <div className="skeleton h-20 w-full" />
            <div className="skeleton h-10 w-full" />
            <div className="skeleton h-36 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <p className="font-display text-xl text-bone">
                {fullName(detail.client.firstName, detail.client.lastName)}
              </p>
              <p className="text-xs text-warm">
                DNI {detail.client.dni} · {frequencyLabel(detail.frequency)} · inicio{" "}
                {formatDateOnly(detail.startDate)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Capital", value: formatMoney(detail.principal) },
                { label: "Interés", value: formatMoney(detail.interestAmount) },
                { label: "Total", value: formatMoney(detail.totalAmount) },
                { label: "Pagado", value: formatMoney(detail.summary.paidAmount) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-warm">
                    {item.label}
                  </p>
                  <p className="text-sm font-semibold text-bone">{item.value}</p>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-warm">
                  Progreso de pago · {detail.summary.paidCount}/
                  {detail.summary.totalCount} cuotas
                </span>
                <span className="font-semibold text-gold">
                  Saldo {formatMoney(detail.summary.balance)}
                </span>
              </div>
              <Progress value={detail.summary.paidAmount} total={detail.totalAmount} />
            </div>

            <div className="max-h-80 overflow-auto rounded-xl border border-white/5">
              <table className="w-full min-w-[360px] text-sm">
                <thead className="sticky top-0 bg-ink-card text-[10px] uppercase tracking-wider text-warm">
                  <tr>
                    <th className="px-3 py-2 text-left">N°</th>
                    <th className="px-3 py-2 text-left">Vence</th>
                    <th className="px-3 py-2 text-right">Monto</th>
                    <th className="px-3 py-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.installments?.map((inst) => {
                    const meta = detail.summary.pending.find((p) => p.id === inst.id);
                    const paid = detail.summary.paid.find((p) => p.id === inst.id);
                    return (
                      <tr key={inst.id} className="border-t border-white/5">
                        <td className="px-3 py-2 text-warm">{inst.number}</td>
                        <td className="px-3 py-2 text-bone/90">
                          {formatDateOnly(inst.dueDate)}
                        </td>
                        <td className="px-3 py-2 text-right text-bone">
                          {formatMoney(inst.amount)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {paid ? (
                            <span className="badge bg-ok/10 text-ok">
                              Pagada {paid.late ? "· con atraso" : ""}
                              <span className="sr-only">
                                {paid.paidAt ? formatInstantLima(paid.paidAt) : ""}
                              </span>
                            </span>
                          ) : meta?.overdue ? (
                            <span className="badge bg-bad/10 text-bad">
                              Atrasada {meta.daysLate}d
                            </span>
                          ) : meta?.dueToday ? (
                            <span className="badge bg-ok/10 text-ok">Vence hoy</span>
                          ) : (
                            <span className="badge bg-white/5 text-warm">Pendiente</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <Toast toast={toast} onClose={clear} />
    </div>
  );
}
