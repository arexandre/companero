"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function UnlockPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pin.length !== 6 || submitting) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/unlock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin })
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        setError(data.error ?? "Não foi possível entrar agora.");
        setPin("");
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError("Sem conexão no momento. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePinChange(value: string) {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 6);
    setPin(digitsOnly);
    if (error) {
      setError(null);
    }
  }

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 py-10">
      <div className="w-full rounded-3xl border-[1.75px] border-ink/25 bg-cream-surface p-7 shadow-warm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-[1.5px] border-ink/30 bg-terracotta-soft text-terracotta">
          <Lock className="h-6 w-6" strokeWidth={2.25} aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-center text-2xl font-bold text-ink-primary">
          Compañero
        </h1>
        <p className="mt-1.5 text-center text-sm text-ink-secondary">
          Digite seu PIN pessoal de 6 dígitos para entrar.
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="sr-only" htmlFor="pin-input">
              PIN de 6 dígitos
            </label>
            <input
              id="pin-input"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              value={pin}
              onChange={(e) => handlePinChange(e.target.value)}
              placeholder="••••••"
              aria-label="PIN de 6 dígitos"
              className="w-full rounded-2xl border-[1.75px] border-ink/25 bg-cream-bg px-4 py-4 text-center text-2xl font-semibold tracking-[0.5em] text-ink-primary tabular-nums outline-none transition focus:border-ink"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-ink/15 bg-terracotta-soft px-3.5 py-2.5 text-center text-sm text-ink-primary"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pin.length !== 6 || submitting}
            className="btn-tactile w-full rounded-2xl bg-terracotta px-5 py-4 text-base font-bold text-cream-surface disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </div>
    </main>
  );
}
