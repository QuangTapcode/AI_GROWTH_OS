"use client";

import { useEffect, useEffectEvent } from "react";

/**
 * Calls onEscape when Esc is pressed while `active`.
 *
 * The listener is attached once per open and always calls the latest onEscape. The previous pattern,
 * `useEffect(..., [isOpen, onClose])` with an inline onClose, re-attached the window listener on every parent
 * render; inside the busy 3D office that left windows where Esc reached no listener at all (2026-11-27:
 * Báo cáo ngày, Ví VietQR and the command palette could not be closed with Esc).
 */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") onEscape();
  });
  useEffect(() => {
    if (!active) return;
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [active]);
}
