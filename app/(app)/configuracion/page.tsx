"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { formatMoney } from "@/lib/format";
import type { Frequency, SettingsDTO } from "@/lib/types";
import { Toast, useToast } from "@/components/ui/Toast";

interface FormState {
  interestPercent: string;
  frequency: Frequency;
  installmentAmount: string;
}

export default function ConfiguracionPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    interestPercent: "10",
    frequency: "WEEKLY",
    installmentAmount: "50",
  });
  const { toast, show, clear } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const settings = await apiFetch<SettingsDTO>("/api/settings");
      setForm({
        interestPercent: String(settings.interestPercent),
        frequency: settings.frequency,
        installmentAmount: String(settings.installmentAmount),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la configuración.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const interestPercent = Number(form.interestPercent);
    const installmentAmount = Number(form.installmentAmount);

    if (!Number.isFinite(interestPercent) || interestPercent < 0) {
      setError("El porcentaje de interés debe ser un número mayor o igual a 0.");
      return;
    }
    if (!Number.isFinite(installmentAmount) || installmentAmount <= 0) {
      setError("El monto de la cuota debe ser mayor a 0.");
      return;
    }

    setSaving(true);
    try {
      await apiFetch<SettingsDTO>("/api/settings", {
        method: "PUT",
        body: JSON.stringify({
          interestPercent,
          frequency: form.frequency,
          installmentAmount,
        }),
      });
      show("Configuración guardada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  const previewAmount = Number(form.installmentAmount);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
          Parámetros
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
          Configuración
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-warm">
          Estos valores se proponen automáticamente al crear un préstamo. El
          administrador puede cambiarlos para cada préstamo en particular.
        </p>
      </header>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-5 sm:p-6">
          {loading ? (
            <div className="space-y-4">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="label" htmlFor="interestPercent">
                  Porcentaje de interés (%)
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
                <p className="mt-1.5 text-xs text-warm">
                  Interés simple sobre el capital: capital × (% / 100).
                </p>
              </div>

              <div>
                <label className="label" htmlFor="frequency">
                  Frecuencia de cobro por defecto
                </label>
                <select
                  id="frequency"
                  className="input"
                  value={form.frequency}
                  onChange={(event) =>
                    setForm({ ...form, frequency: event.target.value as Frequency })
                  }
                >
                  <option value="DAILY">Diaria (+1 día)</option>
                  <option value="WEEKLY">Semanal (+7 días)</option>
                  <option value="MONTHLY">Mensual (+1 mes)</option>
                </select>
              </div>

              <div>
                <label className="label" htmlFor="installmentAmount">
                  Monto de la cuota por defecto (S/)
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
                <p className="mt-1.5 text-xs text-warm">
                  Es libre: por ejemplo S/ 5, S/ 50 o S/ 500.
                </p>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  className="btn btn-ghost w-full sm:w-auto"
                  onClick={load}
                  disabled={saving}
                >
                  Restablecer
                </button>
                <button
                  type="submit"
                  className="btn btn-gold w-full sm:w-auto"
                  disabled={saving}
                >
                  {saving ? "Guardando…" : "Guardar configuración"}
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="card h-fit space-y-4 p-5">
          <h2 className="font-display text-lg text-bone">Vista rápida</h2>
          <div className="rounded-xl border border-gold/20 bg-gold/[0.04] p-4">
            <p className="text-[10px] uppercase tracking-wider text-warm">
              Cuota por defecto
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-gold">
              {Number.isFinite(previewAmount) && previewAmount > 0
                ? formatMoney(previewAmount)
                : "—"}
            </p>
          </div>
          <ul className="space-y-2 text-xs text-warm">
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              Todos los montos se muestran en soles peruanos (PEN).
            </li>
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              Las fechas y atrasos se calculan en horario de Lima.
            </li>
            <li className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
              La última cuota se ajusta para que la suma sea exacta.
            </li>
          </ul>
        </aside>
      </div>

      <Toast toast={toast} onClose={clear} />
    </div>
  );
}
