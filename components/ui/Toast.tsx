"use client";

import { useCallback, useEffect, useState } from "react";

export type ToastTone = "ok" | "error";

export interface ToastState {
  message: string;
  tone: ToastTone;
}

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);

  const show = useCallback((message: string, tone: ToastTone = "ok") => {
    setToast({ message, tone });
  }, []);

  const clear = useCallback(() => setToast(null), []);

  return { toast, show, clear };
}

export function Toast({
  toast,
  onClose,
}: {
  toast: ToastState | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div
      className={`fixed bottom-24 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 animate-fade-up rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl lg:bottom-6 ${
        toast.tone === "ok"
          ? "border-ok/40 bg-[#0f1a13] text-ok"
          : "border-bad/40 bg-[#1a0f0f] text-bad"
      }`}
    >
      {toast.message}
    </div>
  );
}
