"use client";

import { Droplets, Flame, Sparkles } from "lucide-react";
import type { DayCalorieBreakdown } from "@/lib/calories";

type EnergyCardProps = {
  day: DayCalorieBreakdown;
  proteinConsumed: number;
  proteinGoal: number;
  hydrationTotalMl: number;
  waterGoalMl: number;
  onAddWater: (amountMl: number) => void;
  waterBusy?: boolean;
};

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString("pt-BR");
}

function getCalorieCaption(day: DayCalorieBreakdown): string {
  if (day.consumed === 0) {
    return `Meta do dia ${formatNumber(day.effectiveDailyGoal)} kcal · piso suave ${formatNumber(day.minFloor)}`;
  }
  if (day.dayOverflow > 0) {
    return `Acima do combinado em ${formatNumber(day.dayOverflow)} kcal — amanhã seguimos leves`;
  }
  if (day.bonusUsed > 0) {
    const leftBonus = Math.max(0, day.availableBonus - day.bonusUsed);
    return leftBonus > 0
      ? `Usando ${formatNumber(day.bonusUsed)} kcal da reserva · sobram ${formatNumber(leftBonus)}`
      : `Aproveitando ${formatNumber(day.bonusUsed)} kcal da sua reserva bônus`;
  }
  if (day.consumed < day.minFloor) {
    const toFloor = day.minFloor - day.consumed;
    return `Faltam ${formatNumber(toFloor)} kcal para o piso mínimo de energia`;
  }
  const remaining = Math.max(0, day.effectiveDailyGoal - day.consumed);
  if (remaining === 0) {
    return "Na medida certa para hoje";
  }
  return `Restam ${formatNumber(remaining)} kcal dentro do combinado`;
}

export default function EnergyCard({
  day,
  proteinConsumed,
  proteinGoal,
  hydrationTotalMl,
  waterGoalMl,
  onAddWater,
  waterBusy = false
}: EnergyCardProps) {
  const bonusSpan = Math.max(day.bonusVisualCap, day.availableBonus);
  const scaleMax = Math.max(
    day.effectiveDailyGoal + bonusSpan,
    day.consumed,
    1
  );

  const floorPct = (day.layers.floorFilled / scaleMax) * 100;
  const goalPct = (day.layers.goalFilled / scaleMax) * 100;
  const bonusPct = (day.layers.bonusFilled / scaleMax) * 100;
  const overflowPct = (day.layers.overflowFilled / scaleMax) * 100;

  const minFloorMarkerPct = Math.min(98, (day.minFloor / scaleMax) * 100);
  const goalMarkerPct = Math.min(98, (day.effectiveDailyGoal / scaleMax) * 100);

  const proteinPct = Math.min(100, (proteinConsumed / Math.max(1, proteinGoal)) * 100);
  const waterPct = Math.min(100, (hydrationTotalMl / Math.max(1, waterGoalMl)) * 100);

  const hasDilution = day.effectiveDailyGoal < day.baseDailyGoal;

  return (
    <section
      aria-label="Energia, proteína e hidratação"
      className="rounded-3xl border-[1.5px] border-ink/20 bg-cream-surface p-4 shadow-warm"
    >
      {/* Topo do card: calorias grandes + reserva bônus */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-bold leading-none tracking-tight text-ink-primary tabular-nums">
              {formatNumber(day.consumed)}
            </span>
            <span className="text-sm font-medium text-ink-secondary tabular-nums">
              / {formatNumber(day.effectiveDailyGoal)} kcal
            </span>
          </div>
          {hasDilution && (
            <p className="mt-1 text-[11px] text-ink-secondary">
              Ajuste suave na semana (base {formatNumber(day.baseDailyGoal)} · piso protegido{" "}
              {formatNumber(day.minFloor)})
            </p>
          )}
        </div>

        {day.availableBonus > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink/25 bg-amber-soft px-2.5 py-1 text-xs font-semibold text-ink-primary tabular-nums">
            <Sparkles
              className="h-3.5 w-3.5 text-amber-warm"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            +{formatNumber(day.availableBonus)} reserva
          </span>
        )}
      </div>

      {/* Barra Multi-Camadas (4 Zonas) com contorno --ink sutil */}
      <div className="mt-3.5">
        <div
          role="progressbar"
          aria-label="Progresso calórico diário"
          aria-valuemin={0}
          aria-valuemax={day.effectiveDailyGoal}
          aria-valuenow={day.consumed}
          className="relative h-4 w-full overflow-hidden rounded-full border-[1.5px] border-ink/75 bg-cream-muted"
        >
          <div className="flex h-full w-full">
            {floorPct > 0 && (
              <div
                className="h-full bg-olive-mid transition-all duration-300"
                style={{ width: `${floorPct}%` }}
              />
            )}
            {goalPct > 0 && (
              <div
                className="h-full bg-olive transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            )}
            {bonusPct > 0 && (
              <div
                className="h-full bg-amber-warm transition-all duration-300"
                style={{ width: `${bonusPct}%` }}
              />
            )}
            {overflowPct > 0 && (
              <div
                className="h-full bg-terracotta/85 transition-all duration-300"
                style={{ width: `${overflowPct}%` }}
              />
            )}
          </div>

          {/* Marcador sutil do Piso Mínimo (75–80%) */}
          <span
            aria-hidden="true"
            title={`Piso mínimo seguro: ${day.minFloor} kcal`}
            className="pointer-events-none absolute bottom-0 top-0 w-[2px] bg-cream-surface/95"
            style={{ left: `${minFloorMarkerPct}%` }}
          />
          {/* Marcador sutil da Meta Alvo */}
          <span
            aria-hidden="true"
            title={`Meta do dia: ${day.effectiveDailyGoal} kcal`}
            className="pointer-events-none absolute bottom-0 top-0 w-[2px] bg-ink/40"
            style={{ left: `${goalMarkerPct}%` }}
          />
        </div>

        <p className="mt-2 text-xs leading-snug text-ink-secondary">
          {getCalorieCaption(day)}
        </p>
      </div>

      {/* Pílulas de Proteína e Hidratação Rápida */}
      <div className="mt-4 grid grid-cols-1 gap-2.5">
        {/* Proteína */}
        <div className="rounded-2xl border-[1.5px] border-ink/12 bg-cream-bg/90 px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
              <Flame
                className="h-3.5 w-3.5 text-olive"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Proteína
            </span>
            <span className="font-medium text-ink-secondary tabular-nums">
              <strong className="font-semibold text-ink-primary">
                {Math.round(proteinConsumed)}g
              </strong>{" "}
              / {proteinGoal}g
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-ink/25 bg-cream-muted">
            <div
              className="h-full rounded-full bg-olive transition-all duration-300"
              style={{ width: `${proteinPct}%` }}
            />
          </div>
        </div>

        {/* Hidratação */}
        <div className="rounded-2xl border-[1.5px] border-ink/12 bg-cream-bg/90 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                  <Droplets
                    className="h-3.5 w-3.5 text-water-sky"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  Água
                </span>
                <span className="font-medium text-ink-secondary tabular-nums">
                  <strong className="font-semibold text-ink-primary">
                    {formatNumber(hydrationTotalMl)}
                  </strong>{" "}
                  / {formatNumber(waterGoalMl)} ml
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-ink/25 bg-cream-muted">
                <div
                  className="h-full rounded-full bg-water-sky transition-all duration-300"
                  style={{ width: `${waterPct}%` }}
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => onAddWater(250)}
                className="btn-tactile-sm flex min-h-[40px] items-center justify-center rounded-xl bg-water-soft px-2.5 text-xs font-bold text-ink-primary tabular-nums disabled:opacity-50"
              >
                +250
              </button>
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => onAddWater(500)}
                className="btn-tactile-sm flex min-h-[40px] items-center justify-center rounded-xl bg-water-sky px-2.5 text-xs font-bold text-cream-surface tabular-nums disabled:opacity-50"
              >
                +500
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
