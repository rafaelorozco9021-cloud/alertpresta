"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { formatDateOnly, formatMoney } from "@/lib/format";
import type { DashboardDTO, DashboardInstallmentRow } from "@/lib/types";

type Tone = "gold" | "green" | "red" | "bone";

const TONE_TEXT: Record<Tone, string> = {
  gold: "text-gold",
  green: "text-ok",
  red: "text-bad",
  bone: "text-bone",
};

function StatCard({
  label,
  value,
  hint,
  tone = "gold",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}) {
  return (
    <div className="card card-hover p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-warm">
        {label}
      </p>
      <p
        className={`mt-2 font-display text-xl font-semibold leading-tight sm:text-2xl lg:text-[26px] ${TONE_TEXT[tone]}`}
      >
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-warm">{hint}</p> : null}
    </div>
  );
}

function InstallmentList({
  title,
  accent,
  items,
  emptyText,
}: {
  title: string;
  accent: "green" | "red";
  items: DashboardInstallmentRow[];
  emptyText: string;
}) {
  return (
    <section className="card flex flex-col p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg text-bone">{title}</h2>
        <span
          className={`badge ${
            accent === "green" ? "bg-ok/10 text-ok" : "bg-bad/10 text-bad"
          }`}
        >
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-warm">
          {emptyText}
        </p>
      ) : (
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-bone">
                  {item.clientName}
                </p>
                <p className="truncate text-[11px] text-warm">
                  DNI {item.dni} · Cuota {item.number} ·{" "}
                  {accent === "green"
                    ? "vence hoy"
                    : `venció ${formatDateOnly(item.dueDate)}`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold text-bone">
                  {formatMoney(item.amount)}
                </p>
                {accent === "red" ? (
                  <span className="badge mt-1 bg-bad/10 text-bad">
                    {item.daysLate} {item.daysLate === 1 ? "día" : "días"}
                  </span>
                ) : (
                  <span className="badge mt-1 bg-ok/10 text-ok">Hoy</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<DashboardDTO>("/api/dashboard");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el panel.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
            Resumen general
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
            Dashboard
          </h1>
        </div>
        <button onClick={load} className="btn btn-ghost" type="button">
          Actualizar
        </button>
      </header>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="card p-5">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-3 h-7 w-32" />
              <div className="skeleton mt-2 h-3 w-20" />
            </div>
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            <StatCard label="Total prestado" value={formatMoney(data.totalPrestado)} />
            <StatCard
              label="Total por cobrar"
              value={formatMoney(data.totalPorCobrar)}
            />
            <StatCard
              label="Total cobrado"
              value={formatMoney(data.totalCobrado)}
              tone="green"
            />
            <StatCard
              label="Clientes con deuda"
              value={String(data.clientesConDeuda)}
              tone="bone"
            />
            <StatCard
              label="Cuotas atrasadas"
              value={String(data.cuotasAtrasadas)}
              hint={`${formatMoney(data.montoAtrasado)} por cobrar`}
              tone="red"
            />
            <StatCard
              label="Vencen hoy"
              value={String(data.cuotasVencenHoy)}
              hint={`${formatMoney(data.montoVenceHoy)} por cobrar`}
              tone="green"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <InstallmentList
              title="Cobros de hoy"
              accent="green"
              items={data.cobrosDeHoy}
              emptyText="No hay cuotas que venzan hoy."
            />
            <InstallmentList
              title="Pagos atrasados"
              accent="red"
              items={data.pagosAtrasados}
              emptyText="Sin atrasos. Todo al día."
            />
          </div>

          <div className="flex justify-center">
            <Link href="/deudores" className="btn btn-gold w-full sm:w-auto">
              Ir a cobranza
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
