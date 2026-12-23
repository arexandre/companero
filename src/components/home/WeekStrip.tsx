"use client";

import { SlidersHorizontal } from "lucide-react";
import type { DayCalorieBreakdown, DayIndicatorStatus } from "@/lib/calories";

type WeekStripProps = {
  days: DayCalorieBreakdown[];
  selectedDate: string;
  todayDate: string;
  onSelectDate: (localDate: string) => void;
  onOpenSettings: () => void;
};

const WEEKDAY_LABELS = ["S", "T", "Q", "Q", "S", "S", "D"];

const MONTH_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez"
];

function formatDateHeadline(localDate: string, todayDate: string): string {
  const [, m, d] = localDate.split("-").map(Number);
  const label = `${d} ${MONTH_SHORT[(m || 1) - 1] ?? ""}`;
  if (localDate === todayDate) {
    return `Hoje · ${label}`;
  }
  return label;
}

function getDotClass(status: DayIndicatorStatus, selected: boolean): string {
  if (selected) {
    switch (status) {
      case "on_track":
        return "bg-olive-soft";
      case "bonus":
        return "bg-amber-warm";
      case "overflow":
        return "bg-terracotta-soft";
      case "below_floor":
        return "bg-cream-surface/75";
      default:
        return "bg-cream-surface/35";
    }
  }

  switch (status) {
    case "on_track":
      return "bg-olive";
    case "bonus":
      return "bg-amber-warm";
    case "overflow":
      return "bg-terracotta";
    case "below_floor":
      return "bg-olive-mid";
    default:
      return "bg-transparent";
  }
}

export default function WeekStrip({
  days,
  selectedDate,
  todayDate,
  onSelectDate,
  onOpenSettings
}: WeekStripProps) {
  return (
    <header className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
            Compañero
          </p>
          <h1 className="text-lg font-bold leading-tight text-ink-primary">
            {formatDateHeadline(selectedDate, todayDate)}
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Abrir metas e banco de contexto"
          className="btn-tactile-sm flex h-11 w-11 items-center justify-center rounded-2xl bg-cream-surface text-ink-primary"
        >
          <SlidersHorizontal className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>

      <div
        className="grid grid-cols-7 gap-1.5 rounded-2xl border-[1.5px] border-ink/15 bg-cream-muted/60 p-1.5"
        role="tablist"
        aria-label="Dias da semana"
      >
        {days.map((day) => {
          const selected = day.localDate === selectedDate;
          const dayNum = Number(day.localDate.split("-")[2]);
          const isToday = day.localDate === todayDate;

          return (
            <button
              key={day.localDate}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSelectDate(day.localDate)}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 transition active:scale-[0.96] ${
                selected
                  ? "border-[1.5px] border-ink bg-ink text-cream-surface shadow-sm"
                  : isToday
                    ? "border-[1.5px] border-ink/25 bg-cream-surface text-ink-primary"
                    : "text-ink-secondary hover:bg-cream-surface/65"
              }`}
            >
              <span
                className={`text-[10px] font-medium ${
                  selected ? "text-cream-surface/75" : "text-ink-secondary"
                }`}
              >
                {WEEKDAY_LABELS[day.dayIndex]}
              </span>
              <span className="text-sm font-semibold tabular-nums leading-none">
                {dayNum}
              </span>
              <span
                aria-hidden="true"
                className={`mt-0.5 h-1.5 w-1.5 rounded-full ${getDotClass(day.status, selected)}`}
              />
            </button>
          );
        })}
      </div>
    </header>
  );
}
