import Companero from "@/components/mascot/Companero";

const dailyGoal = 1750;
const consumedToday = 0;

export default function Home() {
  const progress = Math.min((consumedToday / dailyGoal) * 100, 100);

  return (
    <main className="mx-auto flex min-h-[100svh] w-full max-w-lg flex-col px-6 pb-6 pt-8">
      <header className="flex items-center justify-between">
        <p className="text-sm font-semibold tracking-wide text-stone-700">COMPAÑERO</p>
        <p className="text-sm text-stone-500">Hoy</p>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center py-10" aria-label="Tu compañero">
        <Companero state="idle" />
        <h1 className="mt-6 text-center text-2xl font-semibold">¡Hola! ¿Qué has comido?</h1>
        <p className="mt-2 text-center text-sm text-stone-500">Estoy aquí para acompañarte.</p>
      </section>

      <section aria-label="Progreso diario" className="mb-8">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Tu día</span>
          <span className="text-stone-500">{consumedToday} / {dailyGoal} kcal</span>
        </div>
        <div
          aria-label={`${progress}% del objetivo diario`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          className="h-3 overflow-hidden rounded-full bg-stone-200"
          role="progressbar"
        >
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </section>

      <nav aria-label="Añadir comida" className="grid grid-cols-2 gap-3">
        <button className="rounded-2xl bg-emerald-700 px-5 py-4 font-semibold text-white" type="button">
          Foto
        </button>
        <button className="rounded-2xl border border-stone-300 bg-white px-5 py-4 font-semibold text-stone-800" type="button">
          Texto
        </button>
      </nav>
    </main>
  );
}
