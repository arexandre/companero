type CompaneroState = "idle" | "morning" | "night_moon" | "happy";

type CompaneroProps = {
  state?: CompaneroState;
};

const expressions: Record<CompaneroState, string> = {
  idle: "•",
  morning: "◡",
  night_moon: "⌒",
  happy: "ᴗ"
};

export default function Companero({ state = "idle" }: CompaneroProps) {
  return (
    <div
      aria-label={`Compañero, estado ${state.replace("_", " ")}`}
      className="relative flex h-48 w-48 items-center justify-center rounded-full bg-amber-100"
      role="img"
    >
      {state === "night_moon" && (
        <span aria-hidden="true" className="absolute right-5 top-4 text-3xl text-amber-500">
          ☾
        </span>
      )}
      <svg aria-hidden="true" className="h-36 w-36" fill="none" viewBox="0 0 144 144">
        <path d="M37 48C23 20 8 33 18 55c5 11 15 15 25 14m64-21c14-28 29-15 19 7-5 11-15 15-25 14" fill="#c98255" stroke="#75452f" strokeWidth="4" />
        <ellipse cx="72" cy="82" fill="#c98255" rx="43" ry="48" stroke="#75452f" strokeWidth="4" />
        <ellipse cx="57" cy="75" fill="#292a25" rx="4" ry="6" />
        <ellipse cx="87" cy="75" fill="#292a25" rx="4" ry="6" />
        <ellipse cx="72" cy="89" fill="#f3c6a9" rx="20" ry="14" />
        <path d="M68 86c2-3 6-3 8 0-1 4-7 4-8 0Z" fill="#75452f" />
        <path d="M72 91v3m0 0c-3 4-7 4-10 1m10-1c3 4 7 4 10 1" stroke="#75452f" strokeLinecap="round" strokeWidth="2" />
        <path d="M29 91H8m24 7H12m103-7h21m-24 7h20" stroke="#75452f" strokeLinecap="round" strokeWidth="2" />
      </svg>
      <span aria-hidden="true" className="absolute bottom-7 text-xl font-bold text-amber-900">
        {expressions[state]}
      </span>
    </div>
  );
}
