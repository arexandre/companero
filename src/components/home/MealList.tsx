"use client";

import { ChevronRight, Utensils } from "lucide-react";
import type { MealRecord } from "@/lib/types";

type MealListProps = {
  meals: MealRecord[];
  timezone: string;
  onSelectMeal: (meal: MealRecord) => void;
};

function formatLocalTime(iso: string, timezone: string): string {
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit"
    }).format(parsed);
  } catch {
    return "";
  }
}

export default function MealList({
  meals,
  timezone,
  onSelectMeal
}: MealListProps) {
  return (
    <section aria-label="Refeições do dia" className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-sm font-bold text-ink-primary">
          Refeições do dia
        </h2>
        <span className="text-xs text-ink-secondary tabular-nums">
          {meals.length === 0
            ? "Nenhum registro"
            : meals.length === 1
              ? "1 refeição"
              : `${meals.length} refeições`}
        </span>
      </div>

      {meals.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border-[1.5px] border-dashed border-ink/20 bg-cream-surface/75 px-5 py-7 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border-[1.5px] border-ink/15 bg-cream-muted/70 text-ink-secondary">
            <Utensils className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-semibold text-ink-primary">
            Nada anotado ainda por aqui
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Toque em Foto ou Escrever para registrar em poucos segundos.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {meals.map((meal) => {
            const hasFraction =
              meal.fractionDenominator > 1 || meal.fractionNumerator !== 1;
            const timeLabel = formatLocalTime(meal.loggedAt, timezone);
            const itemsSummary = meal.items.map((i) => i.name).join(", ");

            return (
              <button
                key={meal.id}
                type="button"
                onClick={() => onSelectMeal(meal)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface p-3.5 text-left shadow-warm transition active:scale-[0.98]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-bold text-ink-primary">
                      {meal.label}
                    </span>
                    {hasFraction && (
                      <span className="shrink-0 rounded-full border border-ink/25 bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-ink-primary tabular-nums">
                        {meal.fractionNumerator}/{meal.fractionDenominator}
                      </span>
                    )}
                    {timeLabel && (
                      <span className="shrink-0 text-xs text-ink-secondary tabular-nums">
                        {timeLabel}
                      </span>
                    )}
                  </div>
                  {itemsSummary && (
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">
                      {itemsSummary}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-right tabular-nums">
                    <p className="text-sm font-bold text-ink-primary">
                      {meal.totalCalories} kcal
                    </p>
                    <p className="text-[11px] font-semibold text-olive">
                      {Math.round(meal.totalProtein)}g prot
                    </p>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 text-ink-secondary/70"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
