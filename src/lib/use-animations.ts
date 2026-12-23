"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "companero_animations_enabled";

function applyDocumentFlag(enabled: boolean) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.animations = enabled ? "on" : "off";
}

/**
 * Controla a preferência de animações do usuário (persistida em localStorage).
 * Padrão: ligado; respeita `prefers-reduced-motion` apenas se o usuário ainda não escolheu manualmente.
 */
export function useAnimationsPreference() {
  const [animationsEnabled, setAnimationsEnabledState] = useState<boolean>(true);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === "true" || stored === "false") {
        const parsed = stored === "true";
        setAnimationsEnabledState(parsed);
        applyDocumentFlag(parsed);
        return;
      }

      const prefersReduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const initial = !prefersReduced;
      setAnimationsEnabledState(initial);
      applyDocumentFlag(initial);
    } catch {
      applyDocumentFlag(true);
    }
  }, []);

  const setAnimationsEnabled = useCallback((next: boolean) => {
    setAnimationsEnabledState(next);
    applyDocumentFlag(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "true" : "false");
    } catch {
      // Ignora erro de quota/privacidade do storage
    }
  }, []);

  return {
    animationsEnabled,
    setAnimationsEnabled
  };
}
