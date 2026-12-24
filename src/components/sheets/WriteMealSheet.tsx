"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookmarkPlus,
  Check,
  Search,
  Sparkles,
  Star,
  UtensilsCrossed
} from "lucide-react";
import BottomSheet from "@/components/sheets/BottomSheet";
import type { PersonalContextRecord } from "@/lib/types";

type WriteMealSheetProps = {
  open: boolean;
  onClose: () => void;
  localDate: string;
  contextItems: PersonalContextRecord[];
  onMealSaved: () => Promise<void>;
  onContextChanged: () => Promise<void>;
  onAnalyzeFreeText: (text: string) => void;
};

const MEAL_LABELS = ["Café da manhã", "Almoço", "Lanche", "Jantar"];

const QUICK_FRACTIONS: Array<{
  label: string;
  num: number;
  den: number;
}> = [
  { label: "1/4", num: 1, den: 4 },
  { label: "1/2", num: 1, den: 2 },
  { label: "1x", num: 1, den: 1 },
  { label: "1,5x", num: 3, den: 2 },
  { label: "2x", num: 2, den: 1 }
];

function guessMealLabel(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return "Café da manhã";
  if (h >= 11 && h < 15) return "Almoço";
  if (h >= 15 && h < 19) return "Lanche";
  return "Jantar";
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export default function WriteMealSheet({
  open,
  onClose,
  localDate,
  contextItems,
  onMealSaved,
  onContextChanged,
  onAnalyzeFreeText
}: WriteMealSheetProps) {
  const [tab, setTab] = useState<"context" | "manual">("context");
  const [label, setLabel] = useState<string>("Almoço");
  const [search, setSearch] = useState("");
  const [selectedContext, setSelectedContext] =
    useState<PersonalContextRecord | null>(null);
  const [fractionIdx, setFractionIdx] = useState(2); // 1x

  // Formulário manual
  const [manualName, setManualName] = useState("");
  const [manualCalories, setManualCalories] = useState("");
  const [manualProtein, setManualProtein] = useState("");
  const [manualGrams, setManualGrams] = useState("100");
  const [saveToContext, setSaveToContext] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLabel(guessMealLabel());
      setSearch("");
      setSelectedContext(null);
      setFractionIdx(2);
      setManualName("");
      setManualCalories("");
      setManualProtein("");
      setManualGrams("100");
      setSaveToContext(true);
      setError(null);
      setTab("context");
    }
  }, [open]);

  const filteredItems = useMemo(() => {
    const q = normalizeSearch(search);
    if (!q) return contextItems.slice(0, 20);
    return contextItems.filter((item) => {
      if (item.normalizedName.includes(q)) return true;
      return item.aliases.some((a) => normalizeSearch(a).includes(q));
    });
  }, [contextItems, search]);

  async function handleQuickLog() {
    if (!selectedContext || saving) return;
    setSaving(true);
    setError(null);

    const frac = QUICK_FRACTIONS[fractionIdx] ?? QUICK_FRACTIONS[2];
    const mult = frac.num / frac.den;
    const grams = Math.round(selectedContext.defaultGrams * mult * 10) / 10;
    const calories = Math.round(selectedContext.calories * mult);
    const protein = Math.round(selectedContext.protein * mult * 10) / 10;
    const carbs = Math.round(selectedContext.carbs * mult * 10) / 10;
    const fat = Math.round(selectedContext.fat * mult * 10) / 10;

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          localDate,
          label,
          source: "quick",
          fractionNumerator: frac.num,
          fractionDenominator: frac.den,
          items: [
            {
              name: selectedContext.name,
              grams,
              baseGrams: selectedContext.defaultGrams,
              calories,
              protein,
              carbs,
              fat,
              contextItemId: selectedContext.id
            }
          ]
        })
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível salvar agora.");
        return;
      }

      await Promise.all([onMealSaved(), onContextChanged()]);
      onClose();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setSaving(false);
    }
  }

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const cleanName = manualName.trim();
    const kcal = Number(manualCalories.replace(",", "."));
    const prot = manualProtein.trim()
      ? Number(manualProtein.replace(",", "."))
      : 0;
    const grams = manualGrams.trim()
      ? Number(manualGrams.replace(",", "."))
      : 100;

    if (!cleanName) {
      setError("Digite o nome do alimento ou refeição.");
      return;
    }
    if (!Number.isFinite(kcal) || kcal < 0) {
      setError("Informe um valor válido de calorias.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          localDate,
          label,
          source: "text",
          rawInput: cleanName,
          fractionNumerator: 1,
          fractionDenominator: 1,
          items: [
            {
              name: cleanName,
              grams: Number.isFinite(grams) && grams > 0 ? grams : 100,
              calories: Math.round(kcal),
              protein: Number.isFinite(prot) && prot >= 0 ? prot : 0,
              saveToContext
            }
          ]
        })
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível salvar agora.");
        return;
      }

      await Promise.all([
        onMealSaved(),
        saveToContext ? onContextChanged() : Promise.resolve()
      ]);
      onClose();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setSaving(false);
    }
  }

  function handleTriggerAiText() {
    const clean = search.trim();
    if (!clean) return;
    onClose();
    onAnalyzeFreeText(clean);
  }

  const activeFraction = QUICK_FRACTIONS[fractionIdx] ?? QUICK_FRACTIONS[2];
  const activeMult = activeFraction.num / activeFraction.den;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Anotar refeição"
      subtitle="Escolha nos seus itens ou descreva para a IA"
    >
      <div className="space-y-4">
        {/* Seletor de momento */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {MEAL_LABELS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setLabel(option)}
              className={`min-h-[40px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition active:scale-[0.97] ${
                label === option
                  ? "bg-ink-primary text-cream-surface"
                  : "bg-cream-surface text-ink-secondary border border-cream-muted"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {/* Segmented Control: Busca + IA vs Manual */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-cream-muted/70 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("context");
              setError(null);
            }}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition ${
              tab === "context"
                ? "bg-cream-surface text-ink-primary shadow-sm"
                : "text-ink-secondary"
            }`}
          >
            Rápido / IA
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("manual");
              if (!manualName && search.trim()) {
                setManualName(search.trim());
              }
              setError(null);
            }}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition ${
              tab === "manual"
                ? "bg-cream-surface text-ink-primary shadow-sm"
                : "text-ink-secondary"
            }`}
          >
            Manual
          </button>
        </div>

        {tab === "context" ? (
          <div className="space-y-3.5">
            {/* Entrada unificada: filtra Contexto Pessoal (custo zero) + dispara IA para frases livres */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (search.trim()) handleTriggerAiText();
              }}
              className="space-y-2.5"
            >
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSelectedContext(null);
                  }}
                  placeholder="Ex.: 1 energético zero, 2 ovos e 1 pão francês"
                  autoFocus
                  className="w-full rounded-2xl border border-cream-muted bg-cream-surface py-3.5 pl-10 pr-4 text-base text-ink-primary placeholder:text-ink-secondary/65 outline-none focus:border-terracotta"
                />
              </div>

              {search.trim().length >= 2 && (
                <button
                  type="submit"
                  className="btn-tactile flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-4 text-sm font-bold text-cream-surface"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                  Analisar com IA: “
                  {search.trim().length > 28
                    ? `${search.trim().slice(0, 28)}…`
                    : search.trim()}
                  ”
                </button>
              )}
            </form>

            {/* Card de confirmação rápida de porção/fração (custo zero de IA) */}
            {selectedContext && (
              <div className="rounded-3xl border border-olive/35 bg-cream-surface p-4 shadow-warm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink-primary">
                      {selectedContext.name}
                    </p>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Base: {selectedContext.defaultUnitLabel || `${selectedContext.defaultGrams}g`} ·{" "}
                      {selectedContext.calories} kcal · {selectedContext.protein}g prot
                    </p>
                  </div>
                  <span className="rounded-full bg-olive-soft px-2.5 py-1 text-xs font-bold text-olive tabular-nums">
                    {Math.round(selectedContext.calories * activeMult)} kcal
                  </span>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-ink-secondary">
                    Porção / fração
                  </p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {QUICK_FRACTIONS.map((f, idx) => (
                      <button
                        key={f.label}
                        type="button"
                        onClick={() => setFractionIdx(idx)}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold tabular-nums transition active:scale-[0.96] ${
                          fractionIdx === idx
                            ? "bg-ink-primary text-cream-surface"
                            : "bg-cream-bg text-ink-primary border border-cream-muted"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleQuickLog}
                  className="btn-tactile flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-olive px-4 text-base font-bold text-cream-surface disabled:opacity-50"
                >
                  <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
                  {saving
                    ? "Salvando..."
                    : `Registrar ${Math.round(selectedContext.calories * activeMult)} kcal`}
                </button>
              </div>
            )}

            {/* Lista de favoritos e frequentes do Banco de Contexto Pessoal */}
            {filteredItems.length > 0 ? (
              <div className="space-y-2">
                <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Seus itens salvos · 1 toque
                </p>
                {filteredItems.map((item) => {
                  const isSelected = selectedContext?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedContext(item);
                        setFractionIdx(2);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                        isSelected
                          ? "border-olive bg-olive-soft/35"
                          : "border-cream-muted bg-cream-surface"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {item.isFavorite && (
                            <Star
                              className="h-3.5 w-3.5 shrink-0 fill-amber-warm text-amber-warm"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate text-sm font-semibold text-ink-primary">
                            {item.name}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                          {item.defaultUnitLabel || `${item.defaultGrams}g`} ·{" "}
                          {Math.round(item.protein)}g prot
                        </p>
                      </div>

                      <span className="shrink-0 rounded-xl bg-cream-bg px-2.5 py-1.5 text-xs font-bold text-ink-primary tabular-nums">
                        {item.calories} kcal
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              !search.trim() && (
                <div className="rounded-3xl border border-dashed border-cream-muted bg-cream-surface/80 p-5 text-center space-y-2">
                  <UtensilsCrossed
                    className="mx-auto h-6 w-6 text-ink-secondary"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-ink-primary">
                    Digite o que comeu acima para a IA estimar
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Itens que você favoritar ou ajustar aparecerão aqui para registro em 1 toque.
                  </p>
                </div>
              )
            )}
          </div>
        ) : (
          <form className="space-y-3.5" onSubmit={handleManualSubmit}>
            <div>
              <label
                htmlFor="manual-name"
                className="mb-1 block text-xs font-semibold text-ink-secondary"
              >
                O que você comeu?
              </label>
              <input
                id="manual-name"
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Ex.: 2 ovos mexidos com pão francês"
                autoFocus
                className="w-full rounded-2xl border border-cream-muted bg-cream-surface px-4 py-3.5 text-base text-ink-primary placeholder:text-ink-secondary/65 outline-none focus:border-terracotta"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="manual-kcal"
                  className="mb-1 block text-xs font-semibold text-ink-secondary"
                >
                  Calorias *
                </label>
                <input
                  id="manual-kcal"
                  type="text"
                  inputMode="numeric"
                  value={manualCalories}
                  onChange={(e) => setManualCalories(e.target.value.replace(/[^\d.,]/g, ""))}
                  placeholder="320"
                  className="w-full rounded-2xl border border-cream-muted bg-cream-surface px-3.5 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-terracotta"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-protein"
                  className="mb-1 block text-xs font-semibold text-ink-secondary"
                >
                  Proteína (g)
                </label>
                <input
                  id="manual-protein"
                  type="text"
                  inputMode="decimal"
                  value={manualProtein}
                  onChange={(e) => setManualProtein(e.target.value.replace(/[^\d.,]/g, ""))}
                  placeholder="18"
                  className="w-full rounded-2xl border border-cream-muted bg-cream-surface px-3.5 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-terracotta"
                />
              </div>

              <div>
                <label
                  htmlFor="manual-grams"
                  className="mb-1 block text-xs font-semibold text-ink-secondary"
                >
                  Gramas
                </label>
                <input
                  id="manual-grams"
                  type="text"
                  inputMode="decimal"
                  value={manualGrams}
                  onChange={(e) => setManualGrams(e.target.value.replace(/[^\d.,]/g, ""))}
                  placeholder="100"
                  className="w-full rounded-2xl border border-cream-muted bg-cream-surface px-3.5 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-terracotta"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSaveToContext((v) => !v)}
              className={`flex min-h-[48px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                saveToContext
                  ? "border-olive/40 bg-olive-soft/45"
                  : "border-cream-muted bg-cream-surface"
              }`}
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-ink-primary">
                <BookmarkPlus className="h-4 w-4 text-olive" aria-hidden="true" />
                Salvar no meu Banco de Contexto
              </span>
              <span
                className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${
                  saveToContext ? "bg-olive justify-end" : "bg-cream-muted justify-start"
                }`}
              >
                <span className="h-5 w-5 rounded-full bg-cream-surface shadow-sm" />
              </span>
            </button>

            {error && (
              <p
                role="alert"
                className="rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-sm text-ink-primary"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn-tactile flex min-h-[54px] w-full items-center justify-center rounded-2xl bg-terracotta px-5 text-base font-bold text-cream-surface disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Salvar refeição"}
            </button>
          </form>
        )}

        {error && tab === "context" && (
          <p
            role="alert"
            className="rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-sm text-ink-primary"
          >
            {error}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
