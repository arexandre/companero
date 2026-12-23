export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function resolveTimeZone(timeZone?: string): string {
  if (!timeZone) {
    return DEFAULT_TIMEZONE;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
    return timeZone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * Converte um instante Date (UTC no Cloudflare Worker) para data civil local `YYYY-MM-DD`
 * no fuso configurado pelo usuário, evitando que o dia vire às 21h no Brasil.
 */
export function getLocalDateString(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const tz = resolveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Could not format local date parts.");
  }

  return `${year}-${month}-${day}`;
}

/**
 * Retorna a hora civil local (0..23) no fuso do usuário.
 */
export function getLocalHour(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const tz = resolveTimeZone(timeZone);
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "2-digit",
    hourCycle: "h23"
  }).format(date);

  const parsed = Number.parseInt(hourStr, 10);
  return Number.isNaN(parsed) ? 0 : parsed % 24;
}

export function isValidLocalDate(value: string): boolean {
  if (!LOCAL_DATE_REGEX.test(value)) {
    return false;
  }
  const [y, m, d] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

/**
 * Soma ou subtrai dias em uma data civil `YYYY-MM-DD` sem sofrer influência de DST ou fuso do servidor.
 */
export function addDaysToLocalDate(localDate: string, offsetDays: number): string {
  if (!isValidLocalDate(localDate)) {
    throw new Error(`Invalid local date: ${localDate}`);
  }
  const [y, m, d] = localDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export type WeekBounds = {
  /** Segunda-feira da semana (YYYY-MM-DD) */
  start: string;
  /** Domingo da semana (YYYY-MM-DD) */
  end: string;
  /** Índice do dia na semana: 0 = Segunda .. 6 = Domingo */
  dayIndex: number;
  /** Lista ordenada das 7 datas civis da semana (Segunda a Domingo) */
  dates: string[];
};

/**
 * Calcula os limites da semana civil (ciclo Segunda a Domingo) para uma data `YYYY-MM-DD`.
 */
export function getWeekBounds(localDate: string): WeekBounds {
  if (!isValidLocalDate(localDate)) {
    throw new Error(`Invalid local date: ${localDate}`);
  }
  const [y, m, d] = localDate.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Dom, 1 = Seg .. 6 = Sab
  const dayIndex = (utcDay + 6) % 7; // 0 = Seg .. 6 = Dom
  const start = addDaysToLocalDate(localDate, -dayIndex);
  const dates = Array.from({ length: 7 }, (_, i) => addDaysToLocalDate(start, i));

  return {
    start,
    end: dates[6],
    dayIndex,
    dates
  };
}
