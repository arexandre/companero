"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Camera, PenLine, RotateCcw } from "lucide-react";
import Companero from "@/components/mascot/Companero";
import EnergyCard from "@/components/home/EnergyCard";
import MealList from "@/components/home/MealList";
import WeekStrip from "@/components/home/WeekStrip";
import AnalyzeReviewSheet, {
  type AnalyzeReviewMode
} from "@/components/sheets/AnalyzeReviewSheet";
import EditMealSheet from "@/components/sheets/EditMealSheet";
import SettingsContextSheet from "@/components/sheets/SettingsContextSheet";
import WriteMealSheet from "@/components/sheets/WriteMealSheet";
import type { AnalyzeStructuredResult } from "@/lib/analyze";
import { getLocalHour } from "@/lib/date";
import {
  compressImageFile,
  type CompressedImageResult
} from "@/lib/image-compress";
import {
  hasLunchInMeals,
  pickNextTapReaction,
  resolveMascotState,
  type MascotTemporaryEvent,
  type TapReaction
} from "@/lib/mascot";
import { useAnimationsPreference } from "@/lib/use-animations";
import type {
  DayPayload,
  MealRecord,
  PersonalContextRecord
} from "@/lib/types";

type ToastState = {
  message: string;
  undoHydrationId?: string;
};

type AnalyzeSessionState = {
  open: boolean;
  mode: AnalyzeReviewMode;
  loading: boolean;
  error: string | null;
  compressedImage: CompressedImageResult | null;
  sourceText: string | null;
  result: AnalyzeStructuredResult | null;
};

const INITIAL_ANALYZE_STATE: AnalyzeSessionState = {
  open: false,
  mode: "photo",
  loading: false,
  error: null,
  compressedImage: null,
  sourceText: null,
  result: null
};

export default function CompaneroApp() {
  const { animationsEnabled, setAnimationsEnabled } = useAnimationsPreference();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayData, setDayData] = useState<DayPayload | null>(null);
  const [contextItems, setContextItems] = useState<PersonalContextRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Bottom Sheets
  const [writeOpen, setWriteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealRecord | null>(null);
  const [analyzeState, setAnalyzeState] = useState<AnalyzeSessionState>(
    INITIAL_ANALYZE_STATE
  );

  // Interações temporárias do Compañero (Prioridade 1)
  const [activeEvent, setActiveEvent] = useState<MascotTemporaryEvent | null>(null);
  const [reactionNonce, setReactionNonce] = useState(0);
  const [activeMicroText, setActiveMicroText] = useState<string | null>(null);
  const lastTapReactionRef = useRef<TapReaction | null>(null);
  const mascotEventTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Input nativo de foto (sem capture fixo para Safari iOS oferecer Câmera + Fototeca)
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Hidratação otimista + toast com desfazer
  const [waterBusy, setWaterBusy] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((next: ToastState) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(next);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  const triggerMascotEvent = useCallback(
    (evt: MascotTemporaryEvent, durationMs = 2800) => {
      if (mascotEventTimerRef.current) {
        clearTimeout(mascotEventTimerRef.current);
      }
      setActiveEvent(evt);
      setReactionNonce((n) => n + 1);
      mascotEventTimerRef.current = setTimeout(() => {
        setActiveEvent(null);
      }, durationMs);
    },
    []
  );

  const fetchDay = useCallback(async (date?: string | null) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    const res = await fetch(`/api/day${qs}`, { cache: "no-store" });
    if (res.status === 401) {
      window.location.href = "/unlock";
      return;
    }
    if (!res.ok) {
      throw new Error("Não foi possível carregar os dados do dia.");
    }
    const payload = (await res.json()) as DayPayload;
    setDayData(payload);
    setSelectedDate(payload.targetDate);
  }, []);

  const fetchContext = useCallback(async () => {
    const res = await fetch("/api/context", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: PersonalContextRecord[] };
    setContextItems(data.items ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await Promise.all([fetchDay(null), fetchContext()]);
      } catch {
        if (active) setError("Não foi possível conectar ao seu banco local.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (mascotEventTimerRef.current) clearTimeout(mascotEventTimerRef.current);
    };
  }, [fetchDay, fetchContext]);

  const resolvedMascot = dayData
    ? resolveMascotState({
        localHour: getLocalHour(new Date(), dayData.settings.timezone),
        activeZone: dayData.summary.currentDay.activeZone,
        consumedCalories: dayData.summary.currentDay.consumed,
        proteinConsumed: dayData.proteinConsumed,
        proteinGoal: dayData.settings.dailyProteinGoal,
        mealsCount: dayData.meals.length,
        hasLunchMeal: hasLunchInMeals(dayData.meals, dayData.settings.timezone),
        activeEvent
      })
    : null;

  useEffect(() => {
    if (!resolvedMascot) return;
    setActiveMicroText(resolvedMascot.suggestedMicroText);
    if (!resolvedMascot.suggestedMicroText) return;

    const bubbleTimer = setTimeout(() => {
      setActiveMicroText(null);
    }, 3400);
    return () => clearTimeout(bubbleTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedMascot?.pose, resolvedMascot?.priorityLayer, reactionNonce]);

  const handleMascotTap = useCallback(() => {
    const nextReaction = pickNextTapReaction(lastTapReactionRef.current);
    lastTapReactionRef.current = nextReaction;
    triggerMascotEvent({ type: "tap", reaction: nextReaction }, 2200);
  }, [triggerMascotEvent]);

  const callAnalyzeApi = useCallback(
    async (body: Record<string, unknown>): Promise<AnalyzeStructuredResult> => {
      const localHour = dayData
        ? getLocalHour(new Date(), dayData.settings.timezone)
        : new Date().getHours();

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...body,
          localHour
        })
      });

      if (res.status === 401) {
        window.location.href = "/unlock";
        throw new Error("Sessão expirada.");
      }

      const data = (await res.json().catch(() => ({}))) as AnalyzeStructuredResult & {
        error?: string;
      };

      if (!res.ok) {
        throw new Error(
          data.error ?? "Não consegui analisar agora. Tente novamente."
        );
      }

      return data;
    },
    [dayData]
  );

  function handleOpenPhotoPicker() {
    if (photoInputRef.current) {
      photoInputRef.current.value = "";
      photoInputRef.current.click();
    }
  }

  async function handlePhotoSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setAnalyzeState({
      open: true,
      mode: "photo",
      loading: true,
      error: null,
      compressedImage: null,
      sourceText: null,
      result: null
    });

    try {
      const compressed = await compressImageFile(file);
      setAnalyzeState((prev) => ({
        ...prev,
        compressedImage: compressed
      }));

      const result = await callAnalyzeApi({
        mode: "photo",
        image: {
          mimeType: compressed.mimeType,
          data: compressed.base64
        }
      });

      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        result
      }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível analisar essa foto.";
      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        error: message
      }));
    }
  }

  async function handleAnalyzeFreeText(text: string) {
    setAnalyzeState({
      open: true,
      mode: "text",
      loading: true,
      error: null,
      compressedImage: null,
      sourceText: text,
      result: null
    });

    try {
      const result = await callAnalyzeApi({
        mode: "text",
        text
      });

      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        result
      }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não foi possível interpretar sua refeição agora.";
      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        error: message
      }));
    }
  }

  async function handleReanalyzeWithHint(hint: string) {
    const compressed = analyzeState.compressedImage;
    if (!compressed) return;

    setAnalyzeState((prev) => ({
      ...prev,
      loading: true,
      error: null
    }));

    try {
      const result = await callAnalyzeApi({
        mode: "photo",
        hint,
        image: {
          mimeType: compressed.mimeType,
          data: compressed.base64
        }
      });

      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        result
      }));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Não consegui reanalisar com essa dica.";
      setAnalyzeState((prev) => ({
        ...prev,
        loading: false,
        error: message
      }));
    }
  }

  async function handleSelectDate(localDate: string) {
    setSelectedDate(localDate);
    try {
      await fetchDay(localDate);
    } catch {
      showToast({ message: "Não foi possível trocar o dia agora." });
    }
  }

  async function handleAddWater(amountMl: number) {
    if (!dayData || waterBusy) return;
    setWaterBusy(true);

    const previousTotal = dayData.hydrationTotalMl;
    setDayData((prev) =>
      prev ? { ...prev, hydrationTotalMl: prev.hydrationTotalMl + amountMl } : prev
    );
    triggerMascotEvent({ type: "water_logged" }, 2600);

    try {
      const res = await fetch("/api/hydration", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amountMl,
          localDate: dayData.targetDate
        })
      });

      if (!res.ok) {
        setDayData((prev) =>
          prev ? { ...prev, hydrationTotalMl: previousTotal } : prev
        );
        showToast({ message: "Não foi possível registrar água." });
        return;
      }

      const created = (await res.json()) as { id: string; amountMl: number };
      showToast({
        message: `+${created.amountMl} ml registrados`,
        undoHydrationId: created.id
      });
      await fetchDay(dayData.targetDate);
    } catch {
      setDayData((prev) =>
        prev ? { ...prev, hydrationTotalMl: previousTotal } : prev
      );
      showToast({ message: "Sem conexão no momento." });
    } finally {
      setWaterBusy(false);
    }
  }

  async function handleUndoWater(hydrationId: string) {
    setToast(null);
    try {
      const res = await fetch(`/api/hydration/${hydrationId}`, {
        method: "DELETE"
      });
      if (res.ok && dayData) {
        await fetchDay(dayData.targetDate);
      }
    } catch {
      showToast({ message: "Não foi possível desfazer agora." });
    }
  }

  const refreshCurrentDay = useCallback(async () => {
    await fetchDay(selectedDate);
  }, [fetchDay, selectedDate]);

  if (loading && !dayData) {
    return (
      <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[430px] flex-col gap-4 px-4 pt-4">
        <div className="h-24 animate-pulse rounded-3xl bg-cream-muted/70" />
        <div className="h-52 animate-pulse rounded-[28px] bg-cream-muted/40" />
        <div className="h-44 animate-pulse rounded-3xl bg-cream-surface" />
      </main>
    );
  }

  if (error && !dayData) {
    return (
      <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center justify-center px-6 text-center">
        <p className="text-base font-semibold text-ink-primary">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-tactile mt-4 min-h-[48px] rounded-2xl bg-terracotta px-5 text-sm font-semibold text-cream-surface"
        >
          Tentar novamente
        </button>
      </main>
    );
  }

  if (!dayData || !resolvedMascot) return null;

  return (
    <div className="relative z-10 min-h-dvh w-full overflow-x-hidden bg-transparent">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handlePhotoSelected}
      />

      <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col gap-3.5 px-4 pb-32 pt-3">
        <WeekStrip
          days={dayData.summary.days}
          selectedDate={dayData.targetDate}
          todayDate={dayData.todayDate}
          onSelectDate={handleSelectDate}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        <Companero
          pose={resolvedMascot.pose}
          isNightScene={resolvedMascot.isNightScene}
          scenePeriod={resolvedMascot.scenePeriod}
          reaction={resolvedMascot.reaction}
          eventType={activeEvent?.type ?? null}
          reactionNonce={reactionNonce}
          microText={activeMicroText}
          animationsEnabled={animationsEnabled}
          onTap={handleMascotTap}
        />

        <EnergyCard
          day={dayData.summary.currentDay}
          proteinConsumed={dayData.proteinConsumed}
          proteinGoal={dayData.settings.dailyProteinGoal}
          hydrationTotalMl={dayData.hydrationTotalMl}
          waterGoalMl={dayData.settings.dailyWaterGoalMl}
          onAddWater={handleAddWater}
          waterBusy={waterBusy}
        />

        <MealList
          meals={dayData.meals}
          timezone={dayData.settings.timezone}
          onSelectMeal={(meal) => setEditingMeal(meal)}
        />
      </main>

      {/* Toast discreto com Desfazer (acima do Dock) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.8rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-[398px] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-[1.5px] border-ink bg-ink px-4 py-3 text-sm text-cream-surface shadow-warm animate-fade-in"
        >
          <span className="font-medium">{toast.message}</span>
          {toast.undoHydrationId && (
            <button
              type="button"
              onClick={() => handleUndoWater(toast.undoHydrationId!)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-cream-surface/15 px-3 text-xs font-semibold text-cream-surface transition active:scale-[0.96]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
              Desfazer
            </button>
          )}
        </div>
      )}

      {/* Dock Inferior Fixo (Botões táteis ilustrados) */}
      <nav
        aria-label="Registrar refeição"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-cream-bg via-cream-bg/95 to-transparent pt-6"
      >
        <div className="pointer-events-auto mx-auto grid w-full max-w-[430px] grid-cols-2 gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleOpenPhotoPicker}
            className="btn-tactile flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-terracotta px-5 text-base font-bold text-cream-surface"
          >
            <Camera className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            Foto
          </button>
          <button
            type="button"
            onClick={() => setWriteOpen(true)}
            className="btn-tactile flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-cream-surface px-5 text-base font-bold text-ink-primary"
          >
            <PenLine className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            Escrever
          </button>
        </div>
      </nav>

      {/* Bottom Sheets Nativos */}
      <AnalyzeReviewSheet
        open={analyzeState.open}
        mode={analyzeState.mode}
        loading={analyzeState.loading}
        error={analyzeState.error}
        previewDataUrl={analyzeState.compressedImage?.previewDataUrl ?? null}
        sourceText={analyzeState.sourceText}
        result={analyzeState.result}
        localDate={dayData.targetDate}
        onClose={() => setAnalyzeState(INITIAL_ANALYZE_STATE)}
        onRetryPhoto={handleOpenPhotoPicker}
        onSwitchToWrite={() => setWriteOpen(true)}
        onReanalyzeWithHint={handleReanalyzeWithHint}
        onSaved={async () => {
          await Promise.all([refreshCurrentDay(), fetchContext()]);
          triggerMascotEvent({ type: "meal_logged" }, 3000);
          showToast({ message: "Refeição anotada!" });
        }}
      />

      <WriteMealSheet
        open={writeOpen}
        onClose={() => setWriteOpen(false)}
        localDate={dayData.targetDate}
        contextItems={contextItems}
        onMealSaved={async () => {
          await refreshCurrentDay();
          triggerMascotEvent({ type: "meal_logged" }, 3000);
          showToast({ message: "Refeição anotada!" });
        }}
        onContextChanged={fetchContext}
        onAnalyzeFreeText={handleAnalyzeFreeText}
      />

      <EditMealSheet
        meal={editingMeal}
        onClose={() => setEditingMeal(null)}
        onMealChanged={refreshCurrentDay}
        onContextChanged={fetchContext}
      />

      <SettingsContextSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={dayData.settings}
        targetDate={dayData.targetDate}
        isDayClosed={dayData.isClosed}
        contextItems={contextItems}
        animationsEnabled={animationsEnabled}
        onToggleAnimations={setAnimationsEnabled}
        onSettingsSaved={refreshCurrentDay}
        onContextChanged={fetchContext}
      />
    </div>
  );
}
