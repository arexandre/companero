"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2
} from "lucide-react";
import BottomSheet from "@/components/sheets/BottomSheet";
import type { PersonalContextRecord, UserSettings } from "@/lib/types";

type SettingsContextSheetProps = {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  targetDate: string;
  isDayClosed: boolean;
  contextItems: PersonalContextRecord[];
  animationsEnabled: boolean;
  onToggleAnimations: (enabled: boolean) => void;
  onSettingsSaved: () => Promise<void>;
  onContextChanged: () => Promise<void>;
};

const FLOOR_RATIOS = [
  { label: "75%", value: 0.75 },
  { label: "78%", value: 0.78 },
  { label: "80%", value: 0.8 }
];

const BONUS_RATIOS = [
  { label: "+15%", value: 0.15 },
  { label: "+20%", value: 0.2 }
];

export default function SettingsContextSheet({
  open,
  onClose,
  settings,
  targetDate,
  isDayClosed,
  contextItems,
  animationsEnabled,
  onToggleAnimations,
  onSettingsSaved,
  onContextChanged
}: SettingsContextSheetProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"goals" | "context">("goals");

  const [calorieGoal, setCalorieGoal] = useState(String(settings.dailyCalorieGoal));
  const [proteinGoal, setProteinGoal] = useState(String(settings.dailyProteinGoal));
  const [waterGoal, setWaterGoal] = useState(String(settings.dailyWaterGoalMl));
  const [minFloorRatio, setMinFloorRatio] = useState(settings.minFloorRatio);
  const [bonusCapRatio, setBonusCapRatio] = useState(settings.bonusCapRatio);
  const [savingGoals, setSavingGoals] = useState(false);
  const [togglingClose, setTogglingClose] = useState(false);

  const [search, setSearch] = useState("");
  const [addingItem, setAddingItem] = useState(false);
  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newGrams, setNewGrams] = useState("100");
  const [newKcal, setNewKcal] = useState("");
  const [newProt, setNewProt] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCalorieGoal(String(settings.dailyCalorieGoal));
    setProteinGoal(String(settings.dailyProteinGoal));
    setWaterGoal(String(settings.dailyWaterGoalMl));
    setMinFloorRatio(settings.minFloorRatio);
    setBonusCapRatio(settings.bonusCapRatio);
    setFeedback(null);
    setAddingItem(false);
  }, [open, settings]);

  const filteredContext = useMemo(() => {
    const q = search
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    if (!q) return contextItems;
    return contextItems.filter((item) => item.normalizedName.includes(q));
  }, [contextItems, search]);

  async function handleSaveGoals(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingGoals) return;
    setSavingGoals(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dailyCalorieGoal: Number(calorieGoal) || settings.dailyCalorieGoal,
          dailyProteinGoal: Number(proteinGoal) || settings.dailyProteinGoal,
          dailyWaterGoalMl: Number(waterGoal) || settings.dailyWaterGoalMl,
          minFloorRatio,
          bonusCapRatio
        })
      });

      if (!res.ok) {
        setFeedback("Não foi possível salvar as metas agora.");
        return;
      }

      await onSettingsSaved();
      setFeedback("Metas atualizadas.");
    } catch {
      setFeedback("Sem conexão no momento.");
    } finally {
      setSavingGoals(false);
    }
  }

  async function handleToggleCloseDay() {
    if (togglingClose) return;
    setTogglingClose(true);
    try {
      const res = await fetch("/api/day/close", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          localDate: targetDate,
          isClosed: !isDayClosed
        })
      });
      if (res.ok) {
        await onSettingsSaved();
      }
    } finally {
      setTogglingClose(false);
    }
  }

  async function handleCreateContextItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingItem || !newName.trim()) return;
    const kcal = Number(newKcal);
    const grams = Number(newGrams) || 100;
    const prot = Number(newProt) || 0;
    if (!Number.isFinite(kcal) || kcal < 0) return;

    setSavingItem(true);
    try {
      const res = await fetch("/api/context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          defaultUnitLabel: newUnit.trim() || null,
          defaultGrams: grams,
          calories: Math.round(kcal),
          protein: prot,
          isFavorite: true
        })
      });
      if (res.ok) {
        setNewName("");
        setNewUnit("");
        setNewGrams("100");
        setNewKcal("");
        setNewProt("");
        setAddingItem(false);
        await onContextChanged();
      }
    } finally {
      setSavingItem(false);
    }
  }

  async function handleToggleFavorite(item: PersonalContextRecord) {
    await fetch(`/api/context/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ isFavorite: !item.isFavorite })
    });
    await onContextChanged();
  }

  async function handleDeleteContext(id: string) {
    await fetch(`/api/context/${id}`, { method: "DELETE" });
    await onContextChanged();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onClose();
    router.replace("/unlock");
    router.refresh();
  }

  const previewFloor = Math.round(
    (Number(calorieGoal) || settings.dailyCalorieGoal) * minFloorRatio
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Metas & Contexto"
      subtitle="100% editável, sem travas"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border-[1.5px] border-ink/15 bg-cream-muted/70 p-1">
          <button
            type="button"
            onClick={() => setTab("goals")}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition ${
              tab === "goals"
                ? "border-[1.5px] border-ink/25 bg-cream-surface text-ink-primary shadow-sm"
                : "text-ink-secondary"
            }`}
          >
            Minhas metas
          </button>
          <button
            type="button"
            onClick={() => setTab("context")}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition ${
              tab === "context"
                ? "border-[1.5px] border-ink/25 bg-cream-surface text-ink-primary shadow-sm"
                : "text-ink-secondary"
            }`}
          >
            Contexto ({contextItems.length})
          </button>
        </div>

        {tab === "goals" ? (
          <div className="space-y-4">
            <form className="space-y-3.5" onSubmit={handleSaveGoals}>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="goal-kcal"
                    className="mb-1 block text-xs font-semibold text-ink-secondary"
                  >
                    Meta (kcal)
                  </label>
                  <input
                    id="goal-kcal"
                    type="text"
                    inputMode="numeric"
                    value={calorieGoal}
                    onChange={(e) => setCalorieGoal(e.target.value.replace(/\D/g, ""))}
                    className="w-full rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-3 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="goal-prot"
                    className="mb-1 block text-xs font-semibold text-ink-secondary"
                  >
                    Proteína (g)
                  </label>
                  <input
                    id="goal-prot"
                    type="text"
                    inputMode="numeric"
                    value={proteinGoal}
                    onChange={(e) => setProteinGoal(e.target.value.replace(/\D/g, ""))}
                    className="w-full rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-3 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="goal-water"
                    className="mb-1 block text-xs font-semibold text-ink-secondary"
                  >
                    Água (ml)
                  </label>
                  <input
                    id="goal-water"
                    type="text"
                    inputMode="numeric"
                    value={waterGoal}
                    onChange={(e) => setWaterGoal(e.target.value.replace(/\D/g, ""))}
                    className="w-full rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-3 py-3 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                </div>
              </div>

              <div className="rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface p-3.5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink-primary">
                      Piso mínimo seguro
                    </span>
                    <span className="font-semibold text-olive tabular-nums">
                      {previewFloor} kcal
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {FLOOR_RATIOS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setMinFloorRatio(opt.value)}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
                          Math.abs(minFloorRatio - opt.value) < 0.01
                            ? "border-[1.5px] border-ink bg-olive text-cream-surface"
                            : "border border-ink/15 bg-cream-bg text-ink-primary"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-ink-primary">
                    Margem visual da reserva bônus
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-1.5">
                    {BONUS_RATIOS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setBonusCapRatio(opt.value)}
                        className={`min-h-[40px] rounded-xl text-xs font-semibold transition ${
                          Math.abs(bonusCapRatio - opt.value) < 0.01
                            ? "border-[1.5px] border-ink bg-amber-warm text-cream-surface"
                            : "border border-ink/15 bg-cream-bg text-ink-primary"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {feedback && (
                <p className="rounded-2xl border border-ink/15 bg-olive-soft/75 px-3.5 py-2.5 text-center text-sm font-medium text-ink-primary">
                  {feedback}
                </p>
              )}

              <button
                type="submit"
                disabled={savingGoals}
                className="btn-tactile flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-terracotta px-5 text-base font-bold text-cream-surface disabled:opacity-50"
              >
                {savingGoals ? "Salvando..." : "Salvar metas"}
              </button>
            </form>

            {/* Preferências do app: Animações, fechar dia e logout */}
            <div className="space-y-2 border-t border-ink/15 pt-3.5">
              <button
                type="button"
                role="switch"
                aria-checked={animationsEnabled}
                onClick={() => onToggleAnimations(!animationsEnabled)}
                className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-4 py-2.5 text-left"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles
                    className="h-4 w-4 shrink-0 text-terracotta"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink-primary">
                      Animações
                    </span>
                    <span className="block text-[11px] text-ink-secondary">
                      Respiração, toques e micro-detalhes do Compañero
                    </span>
                  </span>
                </span>
                <span
                  className={`flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/40 p-0.5 transition ${
                    animationsEnabled
                      ? "bg-olive justify-end"
                      : "bg-cream-muted justify-start"
                  }`}
                >
                  <span className="h-4 w-4 rounded-full bg-cream-surface shadow-sm" />
                </span>
              </button>

              <button
                type="button"
                disabled={togglingClose}
                onClick={handleToggleCloseDay}
                className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-4 text-left text-sm font-medium text-ink-primary transition active:scale-[0.98]"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${isDayClosed ? "text-olive" : "text-ink-secondary"}`}
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  {isDayClosed
                    ? "Dia marcado como encerrado"
                    : "Marcar este dia como encerrado"}
                </span>
                <span className="text-xs font-semibold text-ink-secondary">
                  {isDayClosed ? "Reabrir" : "Encerrar"}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl text-xs font-semibold text-ink-secondary transition hover:bg-cream-muted/60"
              >
                <LogOut className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                Bloquear aplicativo
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-secondary"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar itens salvos..."
                  className="w-full rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface py-3 pl-10 pr-3.5 text-base text-ink-primary outline-none focus:border-ink"
                />
              </div>

              <button
                type="button"
                onClick={() => setAddingItem((v) => !v)}
                className="btn-tactile-sm flex h-12 shrink-0 items-center gap-1 rounded-2xl bg-terracotta px-3.5 text-sm font-bold text-cream-surface"
              >
                <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                Novo
              </button>
            </div>

            {addingItem && (
              <form
                onSubmit={handleCreateContextItem}
                className="rounded-3xl border-[1.5px] border-ink/30 bg-cream-surface p-4 space-y-2.5"
              >
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nome (ex.: Pão francês na chapa)"
                  className="w-full rounded-xl border-[1.5px] border-ink/20 bg-cream-bg px-3.5 py-2.5 text-base text-ink-primary outline-none focus:border-ink"
                />
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="Porção (ex.: 1 unidade, 1 lata 350ml)"
                  className="w-full rounded-xl border-[1.5px] border-ink/20 bg-cream-bg px-3.5 py-2.5 text-base text-ink-primary outline-none focus:border-ink"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newKcal}
                    onChange={(e) => setNewKcal(e.target.value.replace(/\D/g, ""))}
                    placeholder="kcal *"
                    className="rounded-xl border-[1.5px] border-ink/20 bg-cream-bg px-3 py-2.5 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newProt}
                    onChange={(e) => setNewProt(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder="prot (g)"
                    className="rounded-xl border-[1.5px] border-ink/20 bg-cream-bg px-3 py-2.5 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newGrams}
                    onChange={(e) => setNewGrams(e.target.value.replace(/[^\d.,]/g, ""))}
                    placeholder="gramas"
                    className="rounded-xl border-[1.5px] border-ink/20 bg-cream-bg px-3 py-2.5 text-base font-semibold text-ink-primary tabular-nums outline-none focus:border-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="btn-tactile min-h-[46px] w-full rounded-xl bg-terracotta text-sm font-bold text-cream-surface disabled:opacity-50"
                >
                  {savingItem ? "Salvando..." : "Guardar no contexto"}
                </button>
              </form>
            )}

            {filteredContext.length === 0 ? (
              <p className="rounded-2xl border-[1.5px] border-ink/15 bg-cream-surface p-5 text-center text-xs text-ink-secondary">
                Nenhum alimento salvo ainda. Toque em <strong>Novo</strong> ou salve ao registrar uma refeição.
              </p>
            ) : (
              <div className="space-y-2">
                {filteredContext.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border-[1.5px] border-ink/20 bg-cream-surface px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-primary">
                        {item.name}
                      </p>
                      <p className="text-xs text-ink-secondary tabular-nums">
                        {item.defaultUnitLabel || `${item.defaultGrams}g`} ·{" "}
                        {item.calories} kcal · {Math.round(item.protein)}g prot
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={
                          item.isFavorite
                            ? `Remover ${item.name} dos favoritos`
                            : `Favoritar ${item.name}`
                        }
                        onClick={() => handleToggleFavorite(item)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary transition active:scale-[0.95]"
                      >
                        <Star
                          strokeWidth={2.25}
                          className={`h-4 w-4 ${
                            item.isFavorite
                              ? "fill-amber-warm text-ink"
                              : "text-ink-secondary/60"
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir ${item.name}`}
                        onClick={() => handleDeleteContext(item.id)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-secondary/70 transition hover:text-terracotta active:scale-[0.95]"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
