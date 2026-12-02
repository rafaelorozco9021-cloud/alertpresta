"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { NAV, iconProps } from "./nav";

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/5 bg-ink-soft/95 backdrop-blur-xl lg:flex">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <Link href="/dashboard" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/40 bg-gradient-to-br from-gold/20 to-transparent">
            <span className="font-display text-lg gold-text">A</span>
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-xl font-semibold gold-text">
              AlertPresta
            </span>
            <span className="text-[10px] uppercase tracking-[0.2em] text-warm/70">
              Panel
            </span>
          </span>
        </Link>
      </div>

      <div className="mx-5 mb-4 h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent" />

      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group relative flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition ${
                active
                  ? "bg-gold/10 text-gold"
                  : "text-bone/70 hover:bg-white/[0.03] hover:text-bone"
              }`}
            >
              {active ? (
                <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold" />
              ) : null}
              <span className={active ? "text-gold" : "text-warm group-hover:text-gold"}>
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/5 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/30 bg-gold/10 text-sm font-semibold text-gold">
            A
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-medium text-bone">Administrador</span>
            <span className="text-[11px] text-warm">Sesión activa</span>
          </span>
        </div>
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="btn btn-ghost w-full"
        >
          <svg {...iconProps} width={18} height={18}>
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5M21 12H9" />
          </svg>
          {loggingOut ? "Saliendo…" : "Cerrar sesión"}
        </button>
      </div>
    </aside>
  );
}
