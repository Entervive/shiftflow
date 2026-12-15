import React from "react";
import { CalendarPlus } from "lucide-react";
import { ScheduleConfig, ScheduleEntry } from "../../types";
import {
  AgendaDay,
  buildAgendaForWeek,
  formatDateLong,
  formatMinutesAsHours,
  getDayMinutes,
  getDayLabel,
} from "../../utils/mobileDates";
import { EntryChangeMarker } from "../../utils/changeLog";
import { MobileTimetable } from "./MobileTimetable";
import { pluralWithCount } from "./mobileStyles";

interface MobileAgendaProps {
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  weekStartIso: string;
  /** Wybrany dzień (ISO) albo null — wtedy pokazujemy cały tydzień. */
  selectedDateIso: string | null;
  changeMarkers: Map<string, EntryChangeMarker>;
  onSelectDay: (dateIso: string | null) => void;
}

/** Oś czasu liczona z ustawień grafiku (oś godzinowa), nie z danych. */
function resolveAxisMinutes(config: ScheduleConfig): { start: number; end: number } {
  const toMinutes = (time: string): number => {
    const [h, m] = (time || "00:00").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const start = toMinutes(config.startHour);
  const end = toMinutes(config.endHour);
  // Gdy ustawienia są niepoprawne, pokazujemy rozsądne okno 07:00–20:00.
  if (!start || !end || end <= start) return { start: 7 * 60, end: 20 * 60 };
  return { start, end };
}

export const MobileAgenda: React.FC<MobileAgendaProps> = ({
  config,
  entries,
  weekStartIso,
  selectedDateIso,
  changeMarkers,
  onSelectDay,
}) => {
  const allDays = buildAgendaForWeek(entries, weekStartIso);
  const visibleDays = allDays.filter(
    (day) => !selectedDateIso || day.dateIso === selectedDateIso,
  );
  const axis = resolveAxisMinutes(config);

  if (entries.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <CalendarPlus className="mx-auto h-10 w-10 text-zinc-300" />
        <p className="mt-3 text-sm font-bold text-zinc-800">
          Grafik nie został jeszcze zaimportowany
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Otwórz plik grafiku (.shiftflow / .mspdion) przekazany przez firmę, aby zobaczyć swój
          plan pracy.
        </p>
      </div>
    );
  }

  // Widok jednego dnia rozciągamy na pełną wysokość ekranu; w widoku tygodnia
  // dni ułożone są jeden pod drugim i przewijają się normalnie.
  const isSingleDay = visibleDays.length === 1;

  return (
    /* Timetable zajmuje cały widok „Grafik” — bez paska podsumowania, bo
       powtarzał tylko to, co widać już na pasku dni (datę i liczbę godzin).
       Eksport i zapis pozostały w menu trzech kropek w nagłówku. */
    <div
      id="mobile-agenda"
      className={`flex min-h-0 flex-col ${
        isSingleDay ? "flex-1" : "gap-2 px-2 py-2"
      }`}
    >
      {visibleDays.map((day) => (
        <DayTimetable
          key={day.dateIso}
          day={day}
          axisStartMinutes={axis.start}
          axisEndMinutes={axis.end}
          changeMarkers={changeMarkers}
          onSelectDay={onSelectDay}
          showHeader={!selectedDateIso}
          fill={isSingleDay}
        />
      ))}
    </div>
  );
};

const DayTimetable: React.FC<{
  day: AgendaDay;
  axisStartMinutes: number;
  axisEndMinutes: number;
  changeMarkers: Map<string, EntryChangeMarker>;
  onSelectDay: (dateIso: string | null) => void;
  showHeader: boolean;
  /** Rozciągnij oś na całą wysokość ekranu (widok jednego dnia). */
  fill: boolean;
}> = ({
  day,
  axisStartMinutes,
  axisEndMinutes,
  changeMarkers,
  onSelectDay,
  showHeader,
  fill,
}) => {
  const totals = getDayMinutes(day.entries);
  const changedCount = day.entries.filter((entry) => changeMarkers.has(entry.id)).length;

  return (
    <section
      id={`mobile-day-${day.dateIso}`}
      /* W widoku tygodnia sekcje nie mogą się kurczyć — elementy osi są
         pozycjonowane absolutnie, więc skurczona sekcja nie zwiększałaby
         swojej wysokości i dni nachodziłyby na siebie. */
      className={`flex min-h-0 flex-col bg-white ${
        fill ? "flex-1" : "shrink-0 rounded-2xl border border-zinc-200 p-3 shadow-xs"
      } ${!fill && day.isToday ? "border-amber-300 ring-1 ring-amber-200" : ""}`}
    >
      {showHeader && (
        <header className="mb-3 flex items-start justify-between gap-2 border-b border-zinc-100 pb-2">
          <button
            type="button"
            onClick={() => onSelectDay(day.dateIso)}
            className="min-w-0 text-left"
          >
            <h3 className="flex items-center gap-2 text-sm font-black text-zinc-900">
              {getDayLabel(day.day)}
              {day.isToday && (
                <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-zinc-900">
                  Dziś
                </span>
              )}
            </h3>
            <p className="text-[11px] font-semibold text-zinc-500">
              {formatDateLong(day.dateIso)}
            </p>
          </button>

          <div className="shrink-0 text-right">
            <p className="text-sm font-black tabular-nums text-zinc-900">
              {formatMinutesAsHours(totals.totalMinutes)} h
            </p>
            {changedCount > 0 && (
              <p className="text-[10px] font-bold text-amber-700">
                {pluralWithCount(changedCount, "zmiana", "zmiany", "zmian")}
              </p>
            )}
          </div>
        </header>
      )}

      <div className={fill ? "flex min-h-0 flex-1 flex-col px-2 pb-2" : ""}>
        <MobileTimetable
          entries={day.entries}
          axisStartMinutes={axisStartMinutes}
          axisEndMinutes={axisEndMinutes}
          changeMarkers={changeMarkers}
          isToday={day.isToday}
          fill={fill}
        />
      </div>
    </section>
  );
};