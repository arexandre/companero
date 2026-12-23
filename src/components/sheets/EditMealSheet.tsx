"use client";

import { useEffect, useState } from "react";
import { BookmarkPlus, Minus, Plus, Trash2 } from "lucide-react";
import BottomSheet from "@/components/sheets/BottomSheet";
import type { MealRecord } from "@/lib/types";

type EditableItem = {
  id: string;
  name: string;
  grams: number;
  baseGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  contextItemId: string | null;
  saveToContext: boolean;
};

type EditMealSheetProps = {
  meal: MealRecord | null;
  onClose: () => void;
  onMealChanged: () => Promise<void>;
  onContextChanged: () => Promise<void>;
};

const FRACTION_OPTIONS = [
  { label: "1/1", num: 1, den: 1 },
  { label: "1/2", num: 1, den: 2 },
  { label: "1/4", num: 1, den: 4 },
  { label: "1/6", num: 1, den: 6 },
  { label: "1/8", num: 1, den: 8 }
];

function recalcFromGrams(item: EditableItem, newGrams: number): EditableItem {
  const safeGrams = Math.max(0, Math.round(newGrams * 10) / 10);
  const factor = safeGrams / 100;
  return {
    ...item,
    grams: safeGrams,
    calories: Math.round(item.kcalPer100g * factor),
    protein: Math.round(item.proteinPer100g * factor * 10) / 10,
    carbs: Math.round(item.carbsPer100g * factor * 10) / 10,
    fat: Math.round(item.fatPer100g * factor * 10) / 10
  };
}

export default function EditMealSheet({
  meal,
  onClose,
  onMealChanged,
  onContextChanged
}: EditMealSheetProps) {
  const [label, setLabel] = useState("");
  const [fractionNum, setFractionNum] = useState(1);
  const [fractionDen, setFractionDen] = useState(1);
  const [items, setItems] = useState<EditableItem[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meal) return;
    setLabel(meal.label);
    setFractionNum(meal.fractionNumerator || 1);
    setFractionDen(meal.fractionDenominator || 1);
    setConfirmDelete(false);
    setError(null);
    setItems(
      meal.items.map((i) => ({
        id: i.id,
        name: i.name,
        grams: i.grams,
        baseGrams: i.baseGrams > 0 ? i.baseGrams : i.grams,
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        kcalPer100g:
          i.kcalPer100g > 0
            ? i.kcalPer100g
            : i.grams > 0
              ? (i.calories * 100) / i.grams
              : 0,
        proteinPer100g:
          i.proteinPer100g > 0
            ? i.proteinPer100g
            : i.grams > 0
              ? (i.protein * 100) / i.grams
              : 0,
        carbsPer100g: i.carbsPer100g,
        fatPer100g: i.fatPer100g,
        contextItemId: i.contextItemId,
        saveToContext: false
      }))
    );
  }, [meal]);

  function applyFraction(num: number, den: number) {
    setFractionNum(num);
    setFractionDen(den);
    const mult = num / den;
    setItems((prev) =>
      prev.map((item) => recalcFromGrams(item, item.baseGrams * mult))
    );
  }

  function updateItemGrams(index: number, nextGrams: number) {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? recalcFromGrams(item, nextGrams) : item))
    );
  }

  function toggleItemContext(index: number) {
    setItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, saveToContext: !item.saveToContext } : item
      )
    );
  }

  async function handleSave() {
    if (!meal || saving || items.length === 0) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/meals/${meal.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          label: label.trim() || meal.label,
          fractionNumerator: fractionNum,
          fractionDenominator: fractionDen,
          items
        })
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Não foi possível atualizar.");
        return;
      }

      const anyContext = items.some((i) => i.saveToContext);
      await Promise.all([
        onMealChanged(),
        anyContext ? onContextChanged() : Promise.resolve()
      ]);
      onClose();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!meal || saving) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/meals/${meal.id}`, { method: "DELETE" });
      if (!res.ok) {
        setError("Não foi possível excluir esta refeição.");
        return;
      }
      await onMealChanged();
      onClose();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setSaving(false);
    }
  }

  const totalCalories = items.reduce((acc, i) => acc + i.calories, 0);
  const totalProtein = Math.round(items.reduce((acc, i) => acc + i.protein, 0));

  return (
    <BottomSheet
      open={Boolean(meal)}
      onClose={onClose}
      title="Ajustar refeição"
      subtitle={`${totalCalories} kcal · ${totalProtein}g proteína`}
    >
      {meal && (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="edit-meal-label"
              className="mb-1 block text-xs font-semibold text-ink-secondary"
            >
              Nome da refeição
            </label>
            <input
              id="edit-meal-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full rounded-2xl border border-cream-muted bg-cream-surface px-4 py-3 text-base font-medium text-ink-primary outline-none focus:border-terracotta"
            />
          </div>

          {/* Seletor de fração da peça inteira */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-secondary">
              Fração da porção
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {FRACTION_OPTIONS.map((opt) => {
                const active = fractionNum === opt.num && fractionDen === opt.den;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => applyFraction(opt.num, opt.den)}
                    className={`min-h-[42px] rounded-xl text-xs font-semibold tabular-nums transition active:scale-[0.96] ${
                      active
                        ? "bg-ink-primary text-cream-surface"
                        : "border border-cream-muted bg-cream-surface text-ink-primary"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lista de itens com ajuste fino de gramas */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-ink-secondary">
              Itens (ajuste fino por gramas)
            </p>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-2xl border border-cream-muted bg-cream-surface p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-ink-primary">{item.name}</p>
                  <p className="shrink-0 text-xs font-bold text-ink-primary tabular-nums">
                    {item.calories} kcal ·{" "}
                    <span className="text-olive">{Math.round(item.protein)}g</span>
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Reduzir 10g de ${item.name}`}
                      onClick={() => updateItemGrams(idx, Math.max(0, item.grams - 10))}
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
                        if (Number.isFinite(val)) updateItemGrams(idx, val);
                      }}
                      className="w-20 rounded-xl border border-cream-muted bg-cream-bg px-2.5 py-2 text-center text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-terracotta"
                    />
                    <span className="text-xs font-medium text-ink-secondary">g</span>
                    <button
                      type="button"
                      aria-label={`Aumentar 10g de ${item.name}`}
                      onClick={() => updateItemGrams(idx, item.grams + 10)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream-bg text-ink-primary transition active:scale-[0.95]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleItemContext(idx)}
                    className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition active:scale-[0.96] ${
                      item.saveToContext
                        ? "bg-olive-soft text-olive"
                        : "bg-cream-bg text-ink-secondary"
                    }`}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.saveToContext ? "Salvará" : "Contexto"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl bg-terracotta-soft px-3.5 py-2.5 text-sm text-ink-primary"
            >
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className={`btn-tactile flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold ${
                confirmDelete
                  ? "bg-terracotta text-cream-surface"
                  : "bg-cream-surface text-ink-secondary"
              }`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
              {confirmDelete ? "Confirmar" : "Excluir"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="btn-tactile flex min-h-[52px] flex-1 items-center justify-center rounded-2xl bg-terracotta px-5 text-base font-bold text-cream-surface disabled:opacity-50"
            >
              {saving ? "Salvando..." : "Salvar ajustes"}
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
