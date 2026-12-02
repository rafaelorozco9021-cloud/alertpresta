"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { fullName } from "@/lib/format";
import type { ClientDTO } from "@/lib/types";
import Modal from "@/components/ui/Modal";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { Toast, useToast } from "@/components/ui/Toast";

interface FormState {
  firstName: string;
  lastName: string;
  dni: string;
  phone: string;
  address: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  firstName: "",
  lastName: "",
  dni: "",
  phone: "",
  address: "",
  notes: "",
};

export default function ClientesPage() {
  const [clients, setClients] = useState<ClientDTO[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast, show, clear } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClientDTO | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirm, setConfirm] = useState<{
    type: "delete" | "toggle";
    client: ClientDTO;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<ClientDTO[]>(
        `/api/clients?search=${encodeURIComponent(query)}`,
      );
      setClients(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(search), 300);
    return () => clearTimeout(timer);
  }, [search, load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(client: ClientDTO) {
    setEditing(client);
    setForm({
      firstName: client.firstName,
      lastName: client.lastName,
      dni: client.dni,
      phone: client.phone ?? "",
      address: client.address ?? "",
      notes: client.notes ?? "",
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!/^\d{8}$/.test(form.dni)) {
      setFormError("El DNI debe tener exactamente 8 dígitos.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/clients/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(form),
        });
        show("Cliente actualizado.");
      } else {
        await apiFetch("/api/clients", {
          method: "POST",
          body: JSON.stringify(form),
        });
        show("Cliente creado.");
      }
      setFormOpen(false);
      await load(search);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirm() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.type === "delete") {
        await apiFetch(`/api/clients/${confirm.client.id}`, { method: "DELETE" });
        show("Cliente eliminado.");
      } else {
        await apiFetch(`/api/clients/${confirm.client.id}`, {
          method: "PUT",
          body: JSON.stringify({ active: !confirm.client.active }),
        });
        show(confirm.client.active ? "Cliente desactivado." : "Cliente reactivado.");
      }
      setConfirm(null);
      await load(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la acción.");
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  }

  const confirmName = confirm
    ? fullName(confirm.client.firstName, confirm.client.lastName)
    : "";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold/80">
            Cartera
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-bone sm:text-4xl">
            Clientes
          </h1>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn btn-gold w-full sm:w-auto"
        >
          + Nuevo cliente
        </button>
      </header>

      <div className="card p-4">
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
            placeholder="Buscar por nombre, apellido o DNI…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
          {error}
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <div className="hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-white/10 bg-white/[0.02]">
              <tr>
                <th className="th">Cliente</th>
                <th className="th">DNI</th>
                <th className="th">Teléfono</th>
                <th className="th">Dirección</th>
                <th className="th">Préstamos</th>
                <th className="th">Estado</th>
                <th className="th text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <tr key={index} className="border-b border-white/5 last:border-0">
                    <td className="td" colSpan={7}>
                      <div className="skeleton h-6 w-full" />
                    </td>
                  </tr>
                ))
              ) : clients.length === 0 ? (
                <tr>
                  <td className="td py-12 text-center text-warm" colSpan={7}>
                    {search
                      ? "No se encontraron clientes con esa búsqueda."
                      : "Aún no hay clientes registrados."}
                  </td>
                </tr>
              ) : (
                clients.map((client) => (
                  <tr
                    key={client.id}
                    className={`border-b border-white/5 transition last:border-0 hover:bg-white/[0.02] ${
                      client.active ? "" : "opacity-60"
                    }`}
                  >
                    <td className="td">
                      <p className="font-medium text-bone">
                        {fullName(client.firstName, client.lastName)}
                      </p>
                      {client.notes ? (
                        <p className="max-w-[220px] truncate text-[11px] text-warm">
                          {client.notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="td font-mono text-xs">{client.dni}</td>
                    <td className="td">{client.phone ?? "—"}</td>
                    <td className="td max-w-[200px] truncate">
                      {client.address ?? "—"}
                    </td>
                    <td className="td">{client.loanCount ?? 0}</td>
                    <td className="td">
                      {client.active ? (
                        <span className="badge bg-ok/10 text-ok">
                          <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Activo
                        </span>
                      ) : (
                        <span className="badge bg-white/5 text-warm">
                          <span className="h-1.5 w-1.5 rounded-full bg-warm" /> Inactivo
                        </span>
                      )}
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn btn-ghost px-3 py-1.5 text-xs"
                          onClick={() => openEdit(client)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost px-3 py-1.5 text-xs"
                          onClick={() => setConfirm({ type: "toggle", client })}
                        >
                          {client.active ? "Desactivar" : "Activar"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger px-3 py-1.5 text-xs"
                          disabled={(client.loanCount ?? 0) > 0}
                          title={
                            (client.loanCount ?? 0) > 0
                              ? "Tiene préstamos; desactívalo en su lugar"
                              : "Eliminar cliente"
                          }
                          onClick={() => setConfirm({ type: "delete", client })}
                        >
                          Eliminar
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
                <div className="skeleton mt-2 h-3 w-24" />
                <div className="skeleton mt-4 h-10 w-full" />
              </div>
            ))
          ) : clients.length === 0 ? (
            <p className="px-2 py-10 text-center text-sm text-warm">
              {search
                ? "No se encontraron clientes con esa búsqueda."
                : "Aún no hay clientes registrados."}
            </p>
          ) : (
            clients.map((client) => (
              <div
                key={client.id}
                className={`rounded-2xl border border-white/10 bg-white/[0.02] p-4 ${
                  client.active ? "" : "opacity-60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg text-bone">
                      {fullName(client.firstName, client.lastName)}
                    </p>
                    <p className="font-mono text-xs text-warm">DNI {client.dni}</p>
                  </div>
                  {client.active ? (
                    <span className="badge shrink-0 bg-ok/10 text-ok">
                      <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Activo
                    </span>
                  ) : (
                    <span className="badge shrink-0 bg-white/5 text-warm">
                      <span className="h-1.5 w-1.5 rounded-full bg-warm" /> Inactivo
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-warm">
                      Teléfono
                    </p>
                    {client.phone ? (
                      <a
                        href={`tel:${client.phone.replace(/[^+\d]/g, "")}`}
                        className="text-bone underline-offset-2 hover:text-gold hover:underline"
                      >
                        {client.phone}
                      </a>
                    ) : (
                      <p className="text-warm">—</p>
                    )}
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-warm">
                      Préstamos
                    </p>
                    <p className="text-bone">{client.loanCount ?? 0}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] uppercase tracking-wider text-warm">
                      Dirección
                    </p>
                    <p className="truncate text-bone/90">{client.address ?? "—"}</p>
                  </div>
                  {client.notes ? (
                    <div className="col-span-2">
                      <p className="text-[10px] uppercase tracking-wider text-warm">
                        Referencia
                      </p>
                      <p className="text-warm">{client.notes}</p>
                    </div>
                  ) : null}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/5 pt-3">
                  <button
                    type="button"
                    className="btn btn-ghost px-3 py-2 text-xs"
                    onClick={() => openEdit(client)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost px-3 py-2 text-xs"
                    onClick={() => setConfirm({ type: "toggle", client })}
                  >
                    {client.active ? "Desactivar" : "Activar"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger col-span-2 px-3 py-2 text-xs"
                    disabled={(client.loanCount ?? 0) > 0}
                    onClick={() => setConfirm({ type: "delete", client })}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Editar cliente" : "Nuevo cliente"}
        subtitle={editing ? "Actualiza los datos del cliente." : "Registra un nuevo cliente en la cartera."}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="firstName">
                Nombres
              </label>
              <input
                id="firstName"
                className="input"
                value={form.firstName}
                onChange={(event) =>
                  setForm({ ...form, firstName: event.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="lastName">
                Apellidos
              </label>
              <input
                id="lastName"
                className="input"
                value={form.lastName}
                onChange={(event) =>
                  setForm({ ...form, lastName: event.target.value })
                }
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="dni">
                DNI (8 dígitos)
              </label>
              <input
                id="dni"
                className="input font-mono"
                inputMode="numeric"
                maxLength={8}
                value={form.dni}
                onChange={(event) =>
                  setForm({
                    ...form,
                    dni: event.target.value.replace(/\D/g, "").slice(0, 8),
                  })
                }
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="phone">
                Teléfono / WhatsApp
              </label>
              <input
                id="phone"
                className="input"
                inputMode="tel"
                placeholder="987 654 321"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="address">
              Dirección
            </label>
            <input
              id="address"
              className="input"
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
            />
          </div>

          <div>
            <label className="label" htmlFor="notes">
              Referencia / observaciones
            </label>
            <textarea
              id="notes"
              className="input min-h-[90px] resize-y"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </div>

          {formError ? (
            <p className="rounded-xl border border-bad/40 bg-bad/10 px-4 py-3 text-sm text-bad">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              className="btn btn-ghost w-full sm:w-auto"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-gold w-full sm:w-auto"
              disabled={saving}
            >
              {saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear cliente"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirm !== null}
        title={
          confirm?.type === "delete"
            ? "Eliminar cliente"
            : confirm?.client.active
              ? "Desactivar cliente"
              : "Reactivar cliente"
        }
        message={
          confirm?.type === "delete"
            ? `¿Eliminar permanentemente a ${confirmName}? Esta acción no se puede deshacer.`
            : confirm?.client.active
              ? `¿Desactivar a ${confirmName}? No se podrá usar para nuevos préstamos, pero conservará su historial.`
              : `¿Reactivar a ${confirmName}?`
        }
        confirmText={confirm?.type === "delete" ? "Eliminar" : "Confirmar"}
        danger={confirm?.type === "delete"}
        loading={busy}
        onConfirm={handleConfirm}
        onClose={() => setConfirm(null)}
      />

      <Toast toast={toast} onClose={clear} />
    </div>
  );
}
