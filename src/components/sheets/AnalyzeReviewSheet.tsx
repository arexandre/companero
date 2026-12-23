"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  PenLine,
  Plus,
  RefreshCw,
  Ruler,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed
} from "lucide-react";
import BottomSheet from "@/components/sheets/BottomSheet";
import type { AnalyzeStructuredResult } from "@/lib/analyze";
import {
  applyFractionToItems,
  buildCreateMealPayload,
  computeMealTotals,
  createManualReviewItem,
  createReviewItemsFromAnalysis,
  sanitizeFraction,
  updateReviewItemGrams,
  type FractionValue,
  type ReviewMealItem
} from "@/lib/meal-math";

export type AnalyzeReviewMode = "photo" | "text";

type AnalyzeReviewSheetProps = {
  open: boolean;
  mode: AnalyzeReviewMode;
  loading: boolean;
  error: string | null;
  previewDataUrl: string | null;
  sourceText: string | null;
  result: AnalyzeStructuredResult | null;
  localDate: string;
  onClose: () => void;
  onRetryPhoto: () => void;
  onSwitchToWrite: () => void;
  onReanalyzeWithHint: (hint: string) => Promise<void>;
  onSaved: () => Promise<void>;
};

const PRESET_FRACTIONS: Array<{ label: string; value: FractionValue }> = [
  { label: "1/1", value: { numerator: 1, denominator: 1 } },
  { label: "1/2", value: { numerator: 1, denominator: 2 } },
  { label: "1/4", value: { numerator: 1, denominator: 4 } },
  { label: "1/6", value: { numerator: 1, denominator: 6 } },
  { label: "1/8", value: { numerator: 1, denominator: 8 } }
];

const LOADING_MESSAGES_PHOTO = [
  "Observando o prato...",
  "Estimando as porções...",
  "Calculando os detalhes..."
];

const LOADING_MESSAGES_TEXT = [
  "Lendo sua refeição...",
  "Estimando pesos e macros...",
  "Organizando os itens..."
];

export default function AnalyzeReviewSheet({
  open,
  mode,
  loading,
  error,
  previewDataUrl,
  sourceText,
  result,
  localDate,
  onClose,
  onRetryPhoto,
  onSwitchToWrite,
  onReanalyzeWithHint,
  onSaved
}: AnalyzeReviewSheetProps) {
  const [loadingStep, setLoadingStep] = useState(0);
  const [mealLabel, setMealLabel] = useState("Refeição");
  const [fraction, setFraction] = useState<FractionValue>({
    numerator: 1,
    denominator: 1
  });
  const [customFractionOpen, setCustomFractionOpen] = useState(false);
  const [customNum, setCustomNum] = useState("1");
  const [customDen, setCustomDen] = useState("3");

  const [items, setItems] = useState<ReviewMealItem[]>([]);
  const [rememberEdits, setRememberEdits] = useState(true);

  // Dica rápida para reanalisar (modo foto)
  const [hintOpen, setHintOpen] = useState(false);
  const [hintText, setHintText] = useState("");

  // Adicionar item faltante
  const [addingItem, setAddingItem] = useState(false);
  const [newName, setNewName] = useState("");
  const [newGrams, setNewGrams] = useState("100");
  const [newKcal, setNewKcal] = useState("");
  const [newProt, setNewProt] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Alterna mensagens humanas durante o carregamento
  useEffect(() => {
    if (!open || !loading) {
      setLoadingStep(0);
      return;
    }
    const id = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % 3);
    }, 1800);
    return () => clearInterval(id);
  }, [open, loading]);

  // Hidrata estado editável sempre que chega uma nova análise válida
  useEffect(() => {
    if (!result || !result.is_food) return;

    const initialFrac =
      result.is_whole_dish && result.suggested_fraction
        ? sanitizeFraction(result.suggested_fraction)
        : { numerator: 1, denominator: 1 };

    setMealLabel(result.meal_title || "Refeição");
    setFraction(initialFrac);
    setCustomFractionOpen(false);
    setItems(createReviewItemsFromAnalysis(result.items, initialFrac));
    setRememberEdits(true);
    setHintOpen(false);
    setHintText("");
    setAddingItem(false);
    setSaveError(null);
  }, [result]);

  function handleSelectPresetFraction(next: FractionValue) {
    setCustomFractionOpen(false);
    setFraction(next);
    setItems((prev) => applyFractionToItems(prev, next));
  }

  function handleApplyCustomFraction() {
    const num = Number.parseInt(customNum, 10);
    const den = Number.parseInt(customDen, 10);
    if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) {
      return;
    }
    const next = sanitizeFraction({ numerator: num, denominator: den });
    setFraction(next);
    setItems((prev) => applyFractionToItems(prev, next));
  }

  function handleChangeItemGrams(itemId: string, nextGrams: number) {
    setItems((prev) => updateReviewItemGrams(prev, itemId, nextGrams, fraction));
  }

  function handleToggleStar(itemId: string) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, isStarred: !item.isStarred } : item
      )
    );
  }

  function handleRemoveItem(itemId: string) {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  }

  function handleAddMissingItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanName = newName.trim();
    const kcal = Number(newKcal.replace(",", "."));
    const grams = Number(newGrams.replace(",", ".")) || 100;
    const prot = newProt.trim() ? Number(newProt.replace(",", ".")) : 0;

    if (!cleanName || !Number.isFinite(kcal) || kcal < 0) return;

    const created = createManualReviewItem(
      {
        name: cleanName,
        grams,
        calories: kcal,
        protein: Number.isFinite(prot) ? prot : 0
      },
      fraction
    );
    setItems((prev) => [...prev, created]);
    setNewName("");
    setNewGrams("100");
    setNewKcal("");
    setNewProt("");
    setAddingItem(false);
  }

  async function handleHintSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = hintText.trim();
    if (!clean || loading) return;
    await onReanalyzeWithHint(clean);
  }

  async function handleConfirmSave() {
    if (saving || items.length === 0) return;
    setSaving(true);
    setSaveError(null);

    const payload = buildCreateMealPayload({
      localDate,
      label: mealLabel,
      source: mode === "photo" ? "photo" : "text",
      rawInput: sourceText,
      fraction,
      items,
      rememberEdits
    });

    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(data.error ?? "Não foi possível salvar agora.");
        return;
      }

      await onSaved();
      onClose();
    } catch {
      setSaveError("Sem conexão no momento. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  const totals = computeMealTotals(items);
  const hasAnyEditedItem = items.some((i) => i.wasUserEdited);
  const isPresetFraction = PRESET_FRACTIONS.some(
    (p) =>
      p.value.numerator === fraction.numerator &&
      p.value.denominator === fraction.denominator
  );

  const loadingPhrase =
    mode === "photo"
      ? LOADING_MESSAGES_PHOTO[loadingStep]
      : LOADING_MESSAGES_TEXT[loadingStep];

  const sheetTitle = loading
    ? mode === "photo"
      ? "Analisando sua foto"
      : "Interpretando refeição"
    : error || (result && !result.is_food)
      ? "Ops, não deu para ler"
      : "Conferir refeição";

  const sheetSubtitle = loading
    ? "Só um instante"
    : result && result.is_food
      ? `${totals.calories} kcal · ${Math.round(totals.protein)}g proteína`
      : undefined;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={sheetTitle}
      subtitle={sheetSubtitle}
    >
      {/* 1. Estado de Carregamento Tátil (com miniatura arredondada) */}
      {loading && (
        <div className="flex flex-col items-center py-6 text-center">
          {mode === "photo" ? (
            <div className="relative flex h-44 w-44 items-center justify-center overflow-hidden rounded-[28px] border-2 border-terracotta/25 bg-cream-surface shadow-warm">
              {previewDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDataUrl}
                  alt="Prévia do prato"
                  className="h-full w-full object-cover"
                />
              ) : (
                <Camera
                  className="h-10 w-10 text-terracotta/70 animate-pulse"
                  aria-hidden="true"
                />
              )}
              <div className="pointer-events-none absolute inset-0 rounded-[26px] ring-4 ring-inset ring-terracotta/20 animate-pulse" />
            </div>
          ) : (
            <div className="w-full rounded-3xl border border-cream-muted bg-cream-surface p-5 shadow-warm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta-soft text-terracotta animate-pulse">
                <Sparkles className="h-6 w-6" aria-hidden="true" />
              </div>
              {sourceText && (
                <p className="mt-3 text-sm font-medium text-ink-primary">
                  “{sourceText}”
                </p>
              )}
            </div>
          )}

          <p className="mt-5 text-base font-semibold text-ink-primary">
            {loadingPhrase}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Você poderá ajustar frações e gramas antes de salvar.
          </p>
        </div>
      )}

      {/* 2. Estado de Erro ou Não-Alimento (is_food === false) */}
      {!loading && (error || (result && !result.is_food)) && (
        <div className="flex flex-col items-center py-4 text-center">
          {previewDataUrl ? (
            <div className="h-28 w-28 overflow-hidden rounded-3xl border border-cream-muted opacity-90 shadow-warm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewDataUrl}
                alt="Foto enviada"
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-terracotta-soft text-terracotta">
              <UtensilsCrossed className="h-6 w-6" aria-hidden="true" />
            </div>
          )}

          <p className="mt-4 max-w-xs text-sm font-medium leading-relaxed text-ink-primary">
            {error ||
              result?.non_food_reason ||
              "Não consegui identificar alimentos nessa foto."}
          </p>

          <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRetryPhoto}
              className="btn-tactile flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-terracotta px-4 text-sm font-bold text-cream-surface"
            >
              <Camera className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
              Outra foto
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToWrite();
              }}
              className="btn-tactile flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-cream-surface px-4 text-sm font-bold text-ink-primary"
            >
              <PenLine className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
              Escrever
            </button>
          </div>
        </div>
      )}

      {/* 3. Estado de Revisão Editável */}
      {!loading && !error && result && result.is_food && (
        <div className="space-y-4">
          {/* Cabeçalho com miniatura + nome + pílula discreta de escala */}
          <div className="flex items-center gap-3">
            {mode === "photo" && previewDataUrl && (
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-cream-muted shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewDataUrl}
                  alt="Miniatura do prato"
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1.5">
              <input
                type="text"
                aria-label="Nome da refeição"
                value={mealLabel}
                onChange={(e) => setMealLabel(e.target.value)}
                className="w-full rounded-xl border border-cream-muted bg-cream-surface px-3 py-2 text-base font-semibold text-ink-primary outline-none focus:border-terracotta"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {result.reference_object_detected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-olive-soft/75 px-2.5 py-0.5 text-[11px] font-semibold text-olive">
                    <Ruler className="h-3 w-3" aria-hidden="true" />
                    Escala: {result.reference_object_detected}
                  </span>
                )}
                {result.confidence === "low" && (
                  <span className="rounded-full bg-amber-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-primary">
                    Estimativa aproximada — vale conferir
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Dica rápida recolhível para reanalisar com IA (modo foto) */}
          {mode === "photo" && previewDataUrl && (
            <div className="rounded-2xl border border-cream-muted bg-cream-surface/80">
              <button
                type="button"
                onClick={() => setHintOpen((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between px-3.5 text-xs font-semibold text-ink-secondary"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                  Corrigir detalhe com IA
                </span>
                {hintOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {hintOpen && (
                <form
                  onSubmit={handleHintSubmit}
                  className="flex items-center gap-2 border-t border-cream-muted px-3 pb-3 pt-2.5"
                >
                  <input
                    type="text"
                    value={hintText}
                    onChange={(e) => setHintText(e.target.value)}
                    placeholder="Ex.: era zero açúcar, feito na airfryer..."
                    className="min-w-0 flex-1 rounded-xl border border-cream-muted bg-cream-bg px-3 py-2 text-base text-ink-primary placeholder:text-ink-secondary/65 outline-none focus:border-terracotta"
                  />
                  <button
                    type="submit"
                    disabled={!hintText.trim()}
                    className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-ink-primary px-3.5 text-xs font-semibold text-cream-surface transition active:scale-[0.96] disabled:opacity-45"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reanalisar
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Seletor de Fração da Peça Inteira */}
          <div
            className={`rounded-2xl p-3 ${
              result.is_whole_dish
                ? "border border-amber-warm/50 bg-amber-soft/45"
                : "bg-cream-muted/45"
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-primary">
                {result.is_whole_dish
                  ? "Peça inteira detectada — escolha sua fatia"
                  : "Fração consumida"}
              </p>
              <span className="text-xs font-bold text-ink-secondary tabular-nums">
                {fraction.numerator}/{fraction.denominator}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {PRESET_FRACTIONS.map((opt) => {
                const active =
                  !customFractionOpen &&
                  fraction.numerator === opt.value.numerator &&
                  fraction.denominator === opt.value.denominator;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => handleSelectPresetFraction(opt.value)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold tabular-nums transition active:scale-[0.96] ${
                      active
                        ? "bg-ink-primary text-cream-surface shadow-sm"
                        : "bg-cream-surface text-ink-primary border border-cream-muted"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setCustomFractionOpen((v) => !v);
                  setCustomNum(String(fraction.numerator));
                  setCustomDen(String(fraction.denominator));
                }}
                className={`min-h-[40px] rounded-xl text-xs font-semibold transition active:scale-[0.96] ${
                  customFractionOpen || !isPresetFraction
                    ? "bg-terracotta text-cream-surface shadow-sm"
                    : "bg-cream-surface text-ink-secondary border border-cream-muted"
                }`}
              >
                Outro
              </button>
            </div>

            {customFractionOpen && (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Numerador da fração"
                  value={customNum}
                  onChange={(e) => setCustomNum(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  className="w-16 rounded-xl border border-cream-muted bg-cream-surface px-2.5 py-2 text-center text-base font-semibold tabular-nums outline-none focus:border-terracotta"
                />
                <span className="text-sm font-bold text-ink-secondary">/</span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Denominador da fração"
                  value={customDen}
                  onChange={(e) => setCustomDen(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  className="w-16 rounded-xl border border-cream-muted bg-cream-surface px-2.5 py-2 text-center text-base font-semibold tabular-nums outline-none focus:border-terracotta"
                />
                <button
                  type="button"
                  onClick={handleApplyCustomFraction}
                  className="ml-auto min-h-[40px] rounded-xl bg-ink-primary px-3.5 text-xs font-semibold text-cream-surface transition active:scale-[0.96]"
                >
                  Aplicar
                </button>
              </div>
            )}
          </div>

          {/* Lista de Itens com Ajuste Fino por Gramas + Estrela (Favoritar) */}
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-cream-muted bg-cream-surface p-3.5 shadow-warm space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink-primary leading-snug">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                      <strong className="text-ink-primary">{item.calories} kcal</strong> ·{" "}
                      <span className="text-olive font-medium">
                        {Math.round(item.protein)}g prot
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleStar(item.id)}
                      aria-label={
                        item.isStarred
                          ? `Remover ${item.name} de frequentes`
                          : `Salvar ${item.name} como frequente`
                      }
                      title="Salvar como frequente"
                      className="flex h-10 w-10 items-center justify-center rounded-xl transition active:scale-[0.94]"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          item.isStarred
                            ? "fill-amber-warm text-amber-warm"
                            : "text-ink-secondary/50"
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Remover ${item.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary/60 transition hover:text-terracotta active:scale-[0.94]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Reduzir 10g de ${item.name}`}
                    onClick={() =>
                      handleChangeItemGrams(item.id, Math.max(0, item.grams - 10))
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream-bg text-ink-primary transition active:scale-[0.95]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Gramas de ${item.name}`}
                    value={String(item.grams)}
                    onChange={(e) => {
                      const val = Number(e.target.value.replace(",", "."));
                      if (Number.isFinite(val)) handleChangeItemGrams(item.id, val);
                    }}
                    className="w-20 rounded-xl border border-cream-muted bg-cream-bg px-2.5 py-2 text-center text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-terracotta"
                  />
                  <span className="text-xs font-medium text-ink-secondary">g</span>
                  <button
                    type="button"
                    aria-label={`Aumentar 10g de ${item.name}`}
                    onClick={() => handleChangeItemGrams(item.id, item.grams + 10)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream-bg text-ink-primary transition active:scale-[0.95]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  {item.wasUserEdited && (
                    <span className="ml-auto rounded-full bg-olive-soft/70 px-2 py-0.5 text-[10px] font-semibold text-olive">
                      Ajustado
                    </span>
                  )}
                </div>
              </div>
            ))}

            {/* Botão + mini form para adicionar item faltante */}
            {!addingItem ? (
              <button
                type="button"
                onClick={() => setAddingItem(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-cream-muted bg-cream-surface/60 text-xs font-semibold text-ink-secondary transition active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar item faltante
              </button>
            ) : (
              <form
                onSubmit={handleAddMissingItem}
                className="rounded-2xl border border-terracotta/30 bg-cream-surface p-3.5 space-y-2.5"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: 1 colher de azeite"
                  className="w-full rounded-xl border border-cream-muted bg-cream-bg px-3 py-2.5 text-base text-ink-primary outline-none focus:border-terracotta"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newKcal}
                    onChange={(e) => setNewKcal(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder="kcal *"
                    className="rounded-xl border border-cream-muted bg-cream-bg px-3 py-2 text-base font-semibold tabular-nums outline-none focus:border-terracotta"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newProt}
                    onChange={(e) => setNewProt(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder="prot (g)"
                    className="rounded-xl border border-cream-muted bg-cream-bg px-3 py-2 text-base font-semibold tabular-nums outline-none focus:border-terracotta"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newGrams}
                    onChange={(e) => setNewGrams(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder="gramas"
                    className="rounded-xl border border-cream-muted bg-cream-bg px-3 py-2 text-base font-semibold tabular-nums outline-none focus:border-terracotta"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingItem(false)}
                    className="min-h-[42px] flex-1 rounded-xl border border-cream-muted text-xs font-semibold text-ink-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] flex-1 rounded-xl bg-ink-primary text-xs font-semibold text-cream-surface"
                  >
                    Adicionar
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Toggle discreto de aprendizado apenas quando houve ajuste manual */}
          {hasAnyEditedItem && (
            <button
              type="button"
              onClick={() => setRememberEdits((v) => !v)}
              className="flex min-h-[46px] w-full items-center justify-between rounded-2xl bg-olive-soft/45 px-3.5 py-2.5 text-left"
            >
              <span className="text-xs font-medium text-ink-primary">
                Lembrar meus ajustes nas próximas análises
              </span>
              <span
                className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${
                  rememberEdits ? "bg-olive justify-end" : "bg-cream-muted justify-start"
                }`}
              >
                <span className="h-5 w-5 rounded-full bg-cream-surface shadow-sm" />
              </span>
            </button>
          )}

          {saveError && (
            <p
              role="alert"
              className="rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-sm text-ink-primary"
            >
              {saveError}
            </p>
          )}

          {/* CTA Principal */}
          <button
            type="button"
            disabled={saving || items.length === 0}
            onClick={handleConfirmSave}
            className="btn-tactile flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-base font-bold text-cream-surface disabled:opacity-45"
          >
            <Check className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            {saving
              ? "Salvando..."
              : `Salvar refeição · ${totals.calories} kcal`}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
