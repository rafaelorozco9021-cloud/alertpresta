"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface WhatsAppStatus {
  configured: boolean;
  instance: string;
  ok: boolean;
  state: string | null;
  error?: string;
}

export default function ConfiguracionPage() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("Prueba de WhatsApp desde AlertPresta.");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<WhatsAppStatus>("/api/notifications/whatsapp");
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el estado de WhatsApp.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleTest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSending(true);
    setResult(null);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; error?: string; to?: string }>(
        "/api/notifications/whatsapp",
        { method: "POST", body: JSON.stringify({ phone, message }) },
      );
      setResult(res.ok ? `Mensaje enviado a ${res.to}.` : (res.error ?? "No se pudo enviar."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  }

  const connected = status?.ok && status?.state === "open";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">Sistema</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">Configuración</h1>
        </div>
        <button onClick={load} className="btn btn-ghost" type="button">Actualizar</button>
      </header>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">{error}</div>
      ) : null}
      {result ? (
        <div className="rounded-xl border border-ok/40 bg-ok/10 px-4 py-3 text-sm text-ok">{result}</div>
      ) : null}

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-bone">WhatsApp (Evolution API)</h2>
            <p className="mt-1 text-sm text-warm">
              Se usa para avisos de préstamo creado, recordatorios y rechazo por deuda anterior.
            </p>
          </div>
          {loading ? (
            <span className="badge bg-white/5 text-warm">Comprobando…</span>
          ) : connected ? (
            <span className="badge bg-ok/10 text-ok">Conectado</span>
          ) : (
            <span className="badge bg-bad/10 text-bad">Desconectado</span>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white/[0.03] px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-warm">Configurado</p>
            <p className={`mt-1 text-sm font-semibold ${status?.configured ? "text-ok" : "text-bad"}`}>
              {loading ? "…" : status?.configured ? "Sí (.env)" : "No"}
            </p>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-warm">Instancia</p>
            <p className="mt-1 truncate text-sm font-semibold text-bone">{status?.instance || "—"}</p>
          </div>
          <div className="rounded-xl bg-white/[0.03] px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-warm">Estado Evolution</p>
            <p className={`mt-1 text-sm font-semibold ${connected ? "text-ok" : "text-bad"}`}>
              {loading ? "…" : (status?.state ?? status?.error ?? "desconocido")}
            </p>
          </div>
        </div>

        {!loading && status && !connected ? (
          <p className="mt-4 rounded-xl border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-bad">
            La instancia no está conectada a WhatsApp (estado: {status.state ?? "desconocido"}). 
            Reconecta la instancia &quot;{status.instance}&quot; en tu panel de Evolution API (escanear QR / vincular dispositivo) para poder enviar mensajes.
          </p>
        ) : null}
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl text-bone">Enviar mensaje de prueba</h2>
        <p className="mt-1 text-sm text-warm">Envía un WhatsApp manual para verificar el envío.</p>
        <form onSubmit={handleTest} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="waPhone">Número (con código país)</label>
              <input id="waPhone" className="input" placeholder="Ej. 51987654321" value={phone}
                onChange={(e) => setPhone(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="waMsg">Mensaje</label>
              <input id="waMsg" className="input" value={message}
                onChange={(e) => setMessage(e.target.value)} required />
            </div>
          </div>
          <button type="submit" className="btn btn-gold" disabled={sending || !status?.configured}>
            {sending ? "Enviando…" : "Enviar prueba"}
          </button>
        </form>
      </section>

      <section className="card p-5">
        <h2 className="font-display text-xl text-bone">Reglas del sistema</h2>
        <ul className="mt-3 space-y-2 text-sm text-warm">
          <li>• Moneda: PEN (S/). Zona horaria: America/Lima.</li>
          <li>• Interés fijo: 20% al crear/renovar el préstamo (interés simple).</li>
          <li>• Cobro: diario. Cuota = 5% del capital (sin interés).</li>
          <li>• Recordatorios automáticos: endpoint <code className="text-bone">/api/notifications/reminders</code> (usar scheduler externo con token).</li>
        </ul>
      </section>
    </div>
  );
}
