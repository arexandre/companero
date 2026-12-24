import { describe, expect, it } from "vitest";
import {
  addDaysToLocalDate,
  getLocalDateString,
  getLocalHour,
  getWeekBounds
} from "./date";

describe("date — fuso horário local e ciclo semanal", () => {
  it("não vira o dia às 21h no Brasil quando o Worker está em UTC", () => {
    // 2026-12-24 01:30 UTC corresponde a 2026-12-23 22:30 em America/Sao_Paulo (UTC-3)
    const lateNightBr = new Date("2026-12-24T01:30:00Z");

    expect(getLocalDateString(lateNightBr, "America/Sao_Paulo")).toBe("2026-12-23");
    expect(getLocalHour(lateNightBr, "America/Sao_Paulo")).toBe(22);

    // 2026-12-24 03:05 UTC corresponde a 2026-12-24 00:05 em America/Sao_Paulo
    const afterMidnightBr = new Date("2026-12-24T03:05:00Z");
    expect(getLocalDateString(afterMidnightBr, "America/Sao_Paulo")).toBe("2026-12-24");
    expect(getLocalHour(afterMidnightBr, "America/Sao_Paulo")).toBe(0);
  });

  it("calcula semana civil de segunda a domingo corretamente", () => {
    // 2026-12-23 é quarta-feira (dayIndex = 2)
    const wed = getWeekBounds("2026-12-23");
    expect(wed.start).toBe("2026-12-21");
    expect(wed.end).toBe("2026-12-27");
    expect(wed.dayIndex).toBe(2);
    expect(wed.dates).toHaveLength(7);

    // 2026-12-27 é domingo (dayIndex = 6)
    const sun = getWeekBounds("2026-12-27");
    expect(sun.start).toBe("2026-12-21");
    expect(sun.end).toBe("2026-12-27");
    expect(sun.dayIndex).toBe(6);

    // Virada de ano
    expect(addDaysToLocalDate("2026-12-31", 1)).toBe("2027-01-01");
  });
});
