"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Heart } from "lucide-react";
import {
  MASCOT_POSE_FILES,
  type MascotPose,
  type MascotTemporaryEvent,
  type ScenePeriod,
  type TapReaction
} from "@/lib/mascot";

type CompaneroProps = {
  pose?: MascotPose;
  isNightScene?: boolean;
  scenePeriod?: ScenePeriod;
  reaction?: TapReaction | null;
  eventType?: MascotTemporaryEvent["type"] | null;
  reactionNonce?: number;
  microText?: string | null;
  animationsEnabled?: boolean;
  onTap?: () => void;
};

const POSE_LABELS: Record<MascotPose, string> = {
  idle: "tranquilo",
  morning_coffee: "com xícara de café pela manhã",
  siesta: "tirando uma siesta na almofada",
  night_moon: "olhando para a lua",
  happy_energetic: "animado e feliz",
  bonus_relaxed: "relaxado curtindo a reserva",
  full_reflective: "satisfeito e sereno"
};

function getReactionAnimationClass(
  reaction: TapReaction | null,
  animationsEnabled: boolean
): string {
  if (!animationsEnabled) return "";
  switch (reaction) {
    case "wiggle_ears":
      return "mascot-wiggle-ears";
    case "latin_step":
      return "mascot-latin-step";
    case "wave":
      return "mascot-wave";
    case "warm_nod":
    case "send_heart":
      return "mascot-warm-nod";
    default:
      return "mascot-breathe";
  }
}

export default function Companero({
  pose = "idle",
  isNightScene = false,
  scenePeriod = "afternoon",
  reaction = null,
  eventType = null,
  reactionNonce = 0,
  microText = null,
  animationsEnabled = true,
  onTap
}: CompaneroProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [pose]);

  const src = MASCOT_POSE_FILES[pose];
  const animationClass = getReactionAnimationClass(reaction, animationsEnabled);
  const showHeart = animationsEnabled && reaction === "send_heart";
  const showSteam = animationsEnabled && pose === "morning_coffee";
  const showZzz = animationsEnabled && pose === "siesta";
  const showTwinkleStars = animationsEnabled && (isNightScene || pose === "night_moon");
  const showCelebrationParticles =
    animationsEnabled &&
    (eventType === "meal_logged" || eventType === "water_logged");

  return (
    <section
      aria-label="Palco do Compañero"
      className="relative flex flex-col items-center justify-center py-2"
    >
      {/* Palco aberto direto no canvas: halo lunar discreto após 20h ou brilho matinal suave */}
      {isNightScene ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-52 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(44,62,88,0.22)_0%,rgba(44,62,88,0.08)_52%,transparent_74%)]"
        />
      ) : scenePeriod === "morning" ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(247,231,200,0.65)_0%,rgba(247,231,200,0.18)_52%,transparent_74%)]"
        />
      ) : null}

      {/* Lua discreta após 20h (sempre visível no modo noturno; estrelinhas piscam apenas se animações ligadas) */}
      {isNightScene && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1 mx-auto flex max-w-[260px] justify-end pr-3"
        >
          <svg
            className="h-8 w-8 text-amber-soft"
            viewBox="0 0 36 36"
            fill="currentColor"
            stroke="#433228"
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M23.8 22.8A10.6 10.6 0 0 1 13.4 8.2a10.6 10.6 0 1 0 14.4 14.4c-1.3.4-2.6.5-4 .2Z" />
          </svg>
        </div>
      )}

      {/* Estrelas discretas piscando no traço --ink (somente quando animações ligadas) */}
      {showTwinkleStars && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mx-auto max-w-[270px]"
        >
          <svg
            className="mascot-twinkle absolute left-5 top-8 h-3.5 w-3.5 text-amber-warm"
            viewBox="0 0 16 16"
            fill="currentColor"
            stroke="#433228"
            strokeWidth={1.6}
          >
            <path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4Z" />
          </svg>
          <svg
            className="mascot-twinkle absolute left-11 top-16 h-2.5 w-2.5 text-cream-surface"
            style={{ animationDelay: "0.9s" }}
            viewBox="0 0 16 16"
            fill="currentColor"
            stroke="#433228"
            strokeWidth={1.8}
          >
            <path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4Z" />
          </svg>
          <svg
            className="mascot-twinkle absolute right-14 top-12 h-2.5 w-2.5 text-amber-soft"
            style={{ animationDelay: "1.6s" }}
            viewBox="0 0 16 16"
            fill="currentColor"
            stroke="#433228"
            strokeWidth={1.8}
          >
            <path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4Z" />
          </svg>
        </div>
      )}

      {/* Balão discreto de micro-texto (mantido mesmo com animações desligadas) */}
      <div className="relative z-10 flex min-h-[30px] items-center justify-center">
        {microText && (
          <div
            key={`${microText}-${reactionNonce}`}
            className="rounded-full border-[1.5px] border-ink/80 bg-cream-surface px-3.5 py-1 text-xs font-semibold tracking-tight text-ink-primary shadow-tactile-sm animate-fade-in"
          >
            {microText}
          </div>
        )}
      </div>

      {/* Personagem diretamente apoiado no canvas com sombra oval suave */}
      <button
        type="button"
        onClick={onTap}
        aria-label={`Compañero ${POSE_LABELS[pose]}. Toque para interagir.`}
        className="relative z-10 mt-1 flex h-48 w-48 items-end justify-center rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        {/* Sombra oval suave sob os pés */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-1.5 h-3.5 w-32 rounded-full blur-[2px] ${
            isNightScene ? "bg-night-blue/30" : "bg-ink/15"
          }`}
        />

        {/* Micro-vida: Vapor subindo da xícara (morning_coffee) */}
        {showSteam && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[62px] left-1/2 z-20 h-9 w-9 -translate-x-1"
            viewBox="0 0 36 36"
            fill="none"
          >
            <path
              d="M12 28c-2-4 2-7 0-11"
              stroke="#433228"
              strokeWidth={2.25}
              strokeLinecap="round"
              className="mascot-steam"
            />
            <path
              d="M20 29c-2-4 2-7 0-12"
              stroke="#433228"
              strokeWidth={2.25}
              strokeLinecap="round"
              className="mascot-steam"
              style={{ animationDelay: "0.9s" }}
            />
          </svg>
        )}

        {/* Micro-vida: zZz editorial flutuando (siesta) */}
        {showZzz && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-5 top-4 z-20 select-none font-bold text-ink"
          >
            <span className="mascot-zzz inline-block text-xs tracking-tight">z</span>
            <span
              className="mascot-zzz inline-block text-sm tracking-tight"
              style={{ animationDelay: "0.45s" }}
            >
              Z
            </span>
            <span
              className="mascot-zzz inline-block text-xs tracking-tight"
              style={{ animationDelay: "0.9s" }}
            >
              z
            </span>
          </div>
        )}

        {/* Coração flutuante na tap reaction send_heart */}
        {showHeart && (
          <span
            key={`heart-${reactionNonce}`}
            aria-hidden="true"
            className="pointer-events-none absolute right-5 top-5 z-20 text-terracotta mascot-heart-float"
          >
            <Heart
              className="h-5 w-5 fill-terracotta text-ink"
              strokeWidth={2.25}
            />
          </span>
        )}

        {/* Micro-vida: Partículas sutis ao registrar refeição ou água */}
        {showCelebrationParticles && (
          <div
            key={`particles-${reactionNonce}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20"
          >
            <span
              className={`mascot-particle absolute left-7 top-10 h-2.5 w-2.5 rounded-full border-[1.5px] border-ink ${
                eventType === "water_logged" ? "bg-water-sky" : "bg-terracotta"
              }`}
              style={{ "--px": "-10px", "--py": "-14px" } as CSSProperties}
            />
            <span
              className={`mascot-particle absolute right-7 top-9 h-2.5 w-2.5 rounded-full border-[1.5px] border-ink ${
                eventType === "water_logged" ? "bg-water-soft" : "bg-olive"
              }`}
              style={
                {
                  "--px": "12px",
                  "--py": "-16px",
                  animationDelay: "80ms"
                } as CSSProperties
              }
            />
            <span
              className={`mascot-particle absolute right-4 top-20 h-2 w-2 rounded-full border-[1.5px] border-ink ${
                eventType === "water_logged" ? "bg-water-sky" : "bg-amber-warm"
              }`}
              style={
                {
                  "--px": "14px",
                  "--py": "-8px",
                  animationDelay: "140ms"
                } as CSSProperties
              }
            />
          </div>
        )}

        <div
          key={`${pose}-${reaction ?? "idle"}-${reactionNonce}`}
          className={`flex h-48 w-48 items-end justify-center ${animationClass}`}
        >
          {!imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={`Compañero ${POSE_LABELS[pose]}`}
              width={512}
              height={512}
              draggable={false}
              onError={() => setImgFailed(true)}
              className="h-48 w-48 select-none object-contain object-bottom"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-36 w-36 flex-col items-center justify-center rounded-full border-2 border-ink bg-cream-surface text-center"
            >
              <span className="text-sm font-semibold text-ink-primary">Compañero</span>
              <span className="mt-0.5 text-[11px] text-ink-secondary">{pose}</span>
            </div>
          )}
        </div>
      </button>
    </section>
  );
}
