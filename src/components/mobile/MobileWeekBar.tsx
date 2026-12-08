import React, { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ScheduleEntry } from "../../types";
import {
  addDaysIso,
  formatMinutesAsHours,
  getDayMinutes,
  getWeekStartIso,
  resolveEntryDate,
  todayIso,
} from "../../utils/mobileDates";

interface MobileWeekBarProps {
  weekStartIso: string;
  entries: ScheduleEntry[];
  /** Wybrany dzień (ISO) albo null, gdy pracownik chce zobaczyć cały tydzień. */
  selectedDateIso: string | null;
  onChangeWeek: (weekStartIso: string) => void;
  onSelectDate: (dateIso: string | null) => void;
}

const WEEKDAY_LABELS = ["pon", "wt", "śr", "czw", "pt"] as const;
const WEEKDAY_FULL = [
  "poniedziałek",
  "wtorek",
  "środa",
  "czwartek",
  "piątek",
] as const;

interface DayTab {
  dateIso: string;
  /** Skrót dnia tygodnia do kafelka ("pon"). */
  weekdayShort: string;
  /** Dzień miesiąca bez wiodących zer ("12"). */
  dayOfMonth: string;
  shortLabel: string;
  /** Pelna nazwa dnia — do atrybutu title (opis dla czytnikow ekranu). */
  fullLabel: string;
  isToday: boolean;
  isSelected: boolean;
  hasEntries: boolean;
  hours: number;
}

/**
 * Pasek dni w formie zakładek ("pon, 12.10"), podobnie jak w rozkładach
 * zajęć. Aktywny dzień ma niebieski podkreślnik, a plakietka „Dziś”
 * oznacza dzień bieżący.
 */
export const MobileWeekBar: React.FC<MobileWeekBarProps> = ({
  weekStartIso,
  entries,
  selectedDateIso,
  onChangeWeek,
  onSelectDate,
}) => {
  const today = todayIso();

  const days: DayTab[] = [0, 1, 2, 3, 4].map((offset) => {
    const dateIso = addDaysIso(weekStartIso, offset);
    const dayEntries = entries.filter(
      (entry) => resolveEntryDate(entry, weekStartIso) === dateIso,
    );
    const index = offset;

    return {
      dateIso,
      weekdayShort: WEEKDAY_LABELS[index],
      dayOfMonth: dateIso.slice(8, 10),
      shortLabel: `${WEEKDAY_LABELS[index]}, ${dateIso.slice(8, 10)}.${dateIso.slice(5, 7)}`,
      fullLabel: WEEKDAY_FULL[index],
      isToday: dateIso === today,
      isSelected: selectedDateIso === dateIso,
      hasEntries: dayEntries.length > 0,
      hours: getDayMinutes(dayEntries).totalMinutes,
    };
  });

  const isCurrentWeek = weekStartIso === getWeekStartIso(today);
  const hasSelected = days.some((day) => day.isSelected);
  const stripRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  /** Zakres tygodnia w zwięzłej postaci: „12 – 16.10.2026”. */
  const weekRangeLabel = `${weekStartIso.slice(8, 10)} – ${addDaysIso(weekStartIso, 4).slice(8, 10)}.${weekStartIso.slice(5, 7)}.${weekStartIso.slice(0, 4)}`;

  // Przesunięcie palcem w prawo / lewo przewija tydzień — naturalny gest
  // przy planie dnia, który i tak przewija się w pionie.
  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (event: React.TouchEvent) => {
    const start = touchStartX.current;
    touchStartX.current = null;
    if (start === null) return;
    const delta = (event.changedTouches[0]?.clientX ?? start) - start;
    if (Math.abs(delta) < 60) return;
    onChangeWeek(addDaysIso(weekStartIso, delta < 0 ? 7 : -7));
  };

  // Wybrana zakladka może być poza widocznym obszarem po przewinięciu tygodnia,
  // więc przewijamy do niej — inaczej pracownik nie zauważy, co jest zaznaczone.
  useEffect(() => {
    const selected = stripRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    selected?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [weekStartIso, selectedDateIso]);

  return (
    <section
      id="mobile-week-bar"
      className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-xl"
    >
      {/* Pasek dni — kafelki z dniem, datą i liczbą godzin. */}
      <div
        ref={stripRef}
        className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 py-2.5"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {days.map((day) => {
          const isActive = day.isSelected;
          return (
            <button
              key={day.dateIso}
              type="button"
              onClick={() => onSelectDate(isActive ? null : day.dateIso)}
              aria-pressed={isActive}
              title={`${day.fullLabel} ${day.dateIso}`}
              className={`group relative min-w-[4.25rem] flex-1 shrink-0 overflow-hidden rounded-2xl px-2 py-1.5 text-center transition-all duration-200 active:scale-[0.96] ${
                isActive
                  ? "bg-emerald-600 text-white shadow-[0_1px_2px_rgba(5,150,105,0.2),0_10px_24px_-14px_rgba(5,150,105,0.7)]"
                  : "bg-zinc-100 text-zinc-600 active:bg-zinc-200"
              }`}
            >
              <span
                className={`block text-[10px] font-extrabold uppercase tracking-wider ${
                  isActive ? "text-white/85" : "text-zinc-500"
                }`}
              >
                {day.weekdayShort}
              </span>
              <span className="mt-px block text-sm font-extrabold tabular-nums leading-tight">
                {day.dayOfMonth}
              </span>
              <span
                className={`mt-px block text-[10px] font-bold tabular-nums ${
                  isActive
                    ? "text-white/90"
                    : day.hasEntries
                      ? "text-emerald-600"
                      : "text-zinc-400"
                }`}
              >
                {day.hasEntries ? `${formatMinutesAsHours(day.hours)} h` : "—"}
              </span>
              {/* Kropka dnia dzisiejszego zostaje widoczna także na aktywnym kafelku. */}
              {day.isToday && (
                <span
                  aria-label="Dziś"
                  className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                    isActive ? "bg-white" : "bg-amber-500"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Nawigacja tygodni jako segmenty + zakładka całego tygodnia. */}
      <div className="flex items-center gap-2 px-3 pb-2.5">
        <div className="flex items-center rounded-full bg-zinc-100 p-0.5">
          <button
            type="button"
            onClick={() => onChangeWeek(addDaysIso(weekStartIso, -7))}
            className="flex h-7 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors active:bg-white"
            aria-label="Poprzedni tydzień"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeWeek(addDaysIso(weekStartIso, 7))}
            className="flex h-7 w-9 items-center justify-center rounded-full text-zinc-500 transition-colors active:bg-white"
            aria-label="Następny tydzień"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <span className="text-[11px] font-bold tabular-nums text-zinc-400">
          {weekRangeLabel}
        </span>

        <button
          type="button"
          onClick={() => {
            // Wybrany dzien odznaczamy najpierw i kończymy — inaczej w weekend
            // (gdy pokazywany jest tydzień przyszły, a `isCurrentWeek` bywa
            // fałszywe) natychmiastowy powrót do bieżącego tygodnia cofnąłby
            // zaznaczenie i przełącznik nie robiłby nic.
            if (hasSelected) {
              onSelectDate(null);
              return;
            }
            if (!isCurrentWeek) onChangeWeek(getWeekStartIso(today));
          }}
          aria-pressed={!hasSelected}
          className={`ml-auto rounded-full px-3 py-1.5 text-[11px] font-bold transition-all active:scale-[0.97] ${
            hasSelected
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-zinc-100 text-zinc-500"
          }`}
        >
          {hasSelected ? "Cały tydzień" : isCurrentWeek ? "Ten tydzień" : "Bieżący"}
        </button>
      </div>
    </section>
  );
};

export type { DayTab };
