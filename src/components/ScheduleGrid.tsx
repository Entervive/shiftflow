import React from "react";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  ScheduleConfig,
  ScheduleEntry,
} from "../types";
import {
  calculateSummaryHours,
  generateTimeSlots,
  timeToMinutes,
  calculateDayWorkSchedule,
} from "../utils/scheduleUtils";

interface ScheduleGridProps {
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  onAddAtSlot: (day: DayOfWeek, startTime: string) => void;
  onEditEntry: (entry: ScheduleEntry) => void;
  onDeleteEntry: (id: string) => void;
  onUpdateConfig?: (partial: Partial<ScheduleConfig>) => void;
  readOnly?: boolean;
}

const COLUMN_WIDTHS = [
  3.766,
  7.468,
  8.766, // Poniedziałek (czas, czego dotyczy, szczegóły)
  3.766,
  7.468,
  8.766, // Wtorek
  3.766,
  7.468,
  8.766, // Środa
  3.766,
  7.468,
  8.766, // Czwartek
  3.766,
  7.468,
  8.766, // Piątek
];

export const ScheduleGrid: React.FC<ScheduleGridProps> = ({
  config,
  entries,
  onAddAtSlot,
  onEditEntry,
  onUpdateConfig,
  readOnly = false,
}) => {
  const timeSlots = generateTimeSlots(
    config.startHour,
    config.endHour,
    config.intervalMinutes,
  );
  const summary = calculateSummaryHours(entries, config.industryPreset || "general");
  const dayWork = calculateDayWorkSchedule(entries, config.customWorkHours);

  // Group entries by day for fast lookup
  const entriesByDay: Record<DayOfWeek, ScheduleEntry[]> = {
    poniedziałek: entries.filter((e) => e.day === "poniedziałek"),
    wtorek: entries.filter((e) => e.day === "wtorek"),
    środa: entries.filter((e) => e.day === "środa"),
    czwartek: entries.filter((e) => e.day === "czwartek"),
    piątek: entries.filter((e) => e.day === "piątek"),
  };

  // Pre-calculate which slot is covered by an entry, safely clamped to visible range
  const slotMap: Record<
    DayOfWeek,
    Record<
      number,
      {
        entry: ScheduleEntry;
        isStart: boolean;
        span: number;
        slotOffset: number;
      } | null
    >
  > = {
    poniedziałek: {},
    wtorek: {},
    środa: {},
    czwartek: {},
    piątek: {},
  };

  const baseStartMin = timeToMinutes(config.startHour);

  DAYS_OF_WEEK.forEach((d) => {
    const dayEntries = entriesByDay[d.id];
    dayEntries.forEach((entry) => {
      const eStart = timeToMinutes(entry.startTime);
      const eEnd = timeToMinutes(entry.endTime);
      const startIdx = Math.floor((eStart - baseStartMin) / 15);
      const totalSpan = Math.floor((eEnd - eStart) / 15);

      if (totalSpan <= 0) return;

      const visibleStartSlot = Math.max(0, startIdx);
      const visibleEndSlot = Math.min(timeSlots.length, startIdx + totalSpan);
      const visibleSpan = visibleEndSlot - visibleStartSlot;

      if (visibleSpan > 0) {
        for (
          let currentSlotIdx = visibleStartSlot;
          currentSlotIdx < visibleEndSlot;
          currentSlotIdx++
        ) {
          const offset = currentSlotIdx - startIdx;
          slotMap[d.id][currentSlotIdx] = {
            entry,
            isStart: currentSlotIdx === visibleStartSlot,
            span: visibleSpan,
            slotOffset: offset,
          };
        }
      }
    });
  });

  return (
    <div
      id="schedule-sheet"
      className="bg-white shadow-xl rounded-xs overflow-x-auto print:shadow-none print:m-0 print:p-0"
    >
      <table className="w-full border-collapse border-2 border-black font-sans text-xs select-text min-w-[1050px]">
        <colgroup>
          {COLUMN_WIDTHS.map((width, idx) => (
            <col key={`col-${idx}`} style={{ width: `${width}%` }} />
          ))}
        </colgroup>

        <thead>
          {/* RZĄD 1: Tytuł grafiku na rok szkolny (scalony od lewej do prawej krawędzi) */}
          <tr className="border-b-2 border-black bg-white">
            <th
              colSpan={15}
              className="py-2.5 px-4 text-center font-extrabold text-sm md:text-base tracking-wider uppercase bg-white"
            >
              {config.title || "GRAFIK NA ROK SZKOLNY 2025-2026"}
            </th>
          </tr>

          {/* RZĄD 2: Dane pracownika (Imię i nazwisko od samej lewej, Wymiar etatu do samej prawej) */}
          <tr className="border-b-2 border-black bg-white text-zinc-900 font-medium h-9">
            {/* Kolumny 0..6: Imię i nazwisko (do lewej krawędzi) */}
            <td colSpan={7} className="py-2 px-3 border-r-2 border-black">
              <span className="font-bold">Imię i nazwisko: </span>
              <span className="font-semibold text-zinc-800 ml-1">
                {config.employeeName || ""}
              </span>
            </td>

            {/* Kolumny 7..10: Ważny od */}
            <td colSpan={4} className="py-2 px-3 border-r-2 border-black">
              <span className="font-bold">Ważny od: </span>
              <span className="font-semibold text-zinc-800 ml-1">
                {config.validFrom || ""}
              </span>
            </td>

            {/* Kolumny 11..12: Wymiar etatu */}
            <td
              colSpan={2}
              className="py-2 px-2 border-r border-zinc-300 text-center"
            >
              <span className="font-bold">Wymiar etatu:</span>
            </td>

            {/* Kolumny 13..14: pełny (do samej prawej krawędzi) */}
            <td
              colSpan={2}
              className="py-2 px-2 font-semibold text-zinc-800 text-center"
            >
              {config.employmentType || "pełny"}
            </td>
          </tr>

          {/* RZĄD 3: Dni tygodnia (Poniedziałek, Wtorek, Środa, Czwartek, Piątek) */}
          <tr className="border-b-2 border-black bg-white">
            {DAYS_OF_WEEK.map((d, index) => (
              <th
                key={`hdr-${d.id}`}
                colSpan={3}
                className={`py-2 text-center font-bold text-sm text-black ${
                  index < 4 ? "border-r-2 border-black" : ""
                }`}
              >
                {d.label}
              </th>
            ))}
          </tr>

          {/* RZĄD 4: etat (Pn..Pt - 3 kolumny: typ / zakres godzin np. 8:00 - 14:00 / liczba godzin) */}
          <tr className="bg-white">
            {DAYS_OF_WEEK.map((d, index) => {
              const work = dayWork[d.id];
              const isLastDay = index === 4;
              return (
                <React.Fragment key={`etat-${d.id}`}>
                  {/* Kolumna 1: dla Poniedziałku napis 'etat', dla pozostałych czysta komórka */}
                  <td className="py-1 px-1 font-bold text-center border-r-2 border-r-black border-b border-b-zinc-200 text-black">
                    {index === 0 ? "etat" : ""}
                  </td>
                  {/* Kolumna 2: Zakres godzin etatu (np. 8:00 - 14:00) */}
                  <td
                    className="py-1 px-1 text-center font-bold text-black border-r border-r-zinc-300 border-b border-b-zinc-200 text-[11px] whitespace-nowrap"
                    title={`Zakres godzin etatu (${d.label}): ${work.etatRange || "brak"}`}
                  >
                    {work.etatRange || ""}
                  </td>
                  {/* Kolumna 3: Liczba godzin etatu dla tego dnia */}
                  <td
                    className={`py-1 px-1 text-center font-bold text-black border-b border-b-zinc-200 ${
                      isLastDay ? "" : "border-r-2 border-r-black"
                    }`}
                    title={`Godziny etatu (${d.label}): ${work.etatHours || "0"}h`}
                  >
                    {work.etatHours || "0"}
                  </td>
                </React.Fragment>
              );
            })}
          </tr>

          {/* RZĄD 5: zlecenie (Pn..Pt - 3 kolumny: typ / zakres godzin np. 14:00 - 16:00 / liczba godzin) */}
          <tr className="bg-white">
            {DAYS_OF_WEEK.map((d, index) => {
              const work = dayWork[d.id];
              const isLastDay = index === 4;
              return (
                <React.Fragment key={`zlec-${d.id}`}>
                  {/* Kolumna 1: dla Poniedziałku napis 'zlecenie', dla pozostałych czysta komórka */}
                  <td className="py-1 px-1 font-bold text-center border-r-2 border-r-black border-b-2 border-b-black text-black">
                    {index === 0 ? "zlecenie" : ""}
                  </td>
                  {/* Kolumna 2: Zakres godzin zlecenia (np. 14:00 - 16:00) */}
                  <td
                    className="py-1 px-1 text-center font-bold text-black border-r border-r-zinc-300 border-b-2 border-b-black text-[11px] whitespace-nowrap"
                    title={`Zakres godzin zlecenia (${d.label}): ${work.zlecenieRange || "brak"}`}
                  >
                    {work.zlecenieRange || ""}
                  </td>
                  {/* Kolumna 3: Liczba godzin zlecenia dla tego dnia */}
                  <td
                    className={`py-1 px-1 text-center font-bold text-black border-b-2 border-b-black ${
                      isLastDay ? "" : "border-r-2 border-r-black"
                    }`}
                    title={`Godziny zlecenia (${d.label}): ${work.zlecenieHours || "0"}h`}
                  >
                    {work.zlecenieHours || "0"}
                  </td>
                </React.Fragment>
              );
            })}
          </tr>
        </thead>

        {/* Ciało tabeli z godzinami przesuniętymi bezpośrednio pod etat i zlecenie */}
        <tbody>
          {timeSlots.map((time, slotIdx) => {
            const isLastRow = slotIdx === timeSlots.length - 1;

            return (
              <tr key={`slot-${time}`} className="h-6">
                {/* Dla każdego dnia tygodnia: 3 kolumny (Godzina pod etat/zlecenie, Czego dotyczy, Szczegóły) */}
                {DAYS_OF_WEEK.map((d) => {
                  const dayEntries = entriesByDay[d.id];
                  const slotInfo = slotMap[d.id][slotIdx];

                  // Czy o tej godzinie zaczyna się etat lub zlecenie
                  const isEntryStart = dayEntries.some(
                    (e) => e.startTime === time,
                  );
                  // Czy o tej godzinie kończy się etat lub zlecenie
                  const isEntryEnd = dayEntries.some((e) => e.endTime === time);
                  // Czy ten slot jest ostatnim slotem trwającego wpisu
                  const isEntryLastSlot = slotInfo
                    ? slotInfo.slotOffset === slotInfo.span - 1
                    : false;
                  // Czy kolejny slot rozpoczyna wpis
                  const isNextSlotEntryStart =
                    slotIdx + 1 < timeSlots.length &&
                    dayEntries.some(
                      (e) => e.startTime === timeSlots[slotIdx + 1],
                    );

                  // Klasy poziomego obramowania – specyficzne dla krawędzi (zapobiega konfliktom Tailwind)
                  const topBorderClass =
                    isEntryStart || isEntryEnd
                      ? "border-t-2 border-t-black"
                      : "border-t border-t-zinc-200";
                  const bottomBorderClass =
                    isEntryLastSlot || isNextSlotEntryStart || isLastRow
                      ? "border-b-2 border-b-black"
                      : "border-b border-b-zinc-200";

                  const isInside = !!slotInfo;

                  const rightDayBorder = "border-r-2 border-r-black";

                  return (
                    <React.Fragment key={`day-cell-${d.id}-${slotIdx}`}>
                      {/* 1. Kolumna godziny z wyraźnym prawym obramowaniem oddzielającym czas od treści */}
                      <td
                        className={`p-0 text-center font-bold text-[11px] select-none border-r-2 border-r-black ${topBorderClass} ${bottomBorderClass} ${
                          isInside
                            ? "bg-zinc-100 text-black font-black"
                            : "bg-white text-zinc-900"
                        }`}
                      >
                        {time}
                      </td>

                      {/* 2 i 3: Kolumny wpisu lub puste sloty */}
                      {slotInfo ? (
                        slotInfo.isStart ? (
                          <>
                            {/* Lewa komórka: Czego dotyczy - scalona pionowo */}
                            <td
                              rowSpan={slotInfo.span}
                              onClick={
                                readOnly
                                  ? undefined
                                  : () => onEditEntry(slotInfo.entry)
                              }
                              className="p-1 md:p-2 border-r border-r-zinc-300 border-t-2 border-t-black border-b-2 border-b-black font-extrabold text-xs md:text-sm text-center text-black bg-zinc-100/80 hover:bg-amber-100/80 cursor-pointer transition-colors select-text overflow-hidden"
                              title={`Kliknij, aby edytować: ${slotInfo.entry.subject}`}
                            >
                              <div className="flex flex-col items-center justify-center h-full gap-0.5">
                                <span className="tracking-wide uppercase leading-tight font-black break-words">
                                  {slotInfo.entry.subject}
                                </span>
                                {/* Przy krótkich wpisach (15/30 min) zmieszczamy tu informacje,
                                    które nie zmieściły się w kolumnach obok */}
                                {(() => {
                                  const entry = slotInfo.entry;
                                  const span = slotInfo.span;
                                  if (span >= 4) return null;
                                  const extraParts: string[] = [];
                                  if (span < 2 && entry.location) extraParts.push(entry.location);
                                  if (span < 3 && entry.therapy) extraParts.push(entry.therapy);
                                  extraParts.push(
                                    entry.orderType === "etat"
                                      ? "etat"
                                      : entry.orderName || entry.orderType,
                                  );
                                  if (extraParts.length === 0) return null;
                                  return (
                                    <div className="text-[8px] md:text-[9px] font-semibold text-zinc-600 normal-case tracking-normal leading-tight break-words">
                                      {extraParts.join(" • ")}
                                    </div>
                                  );
                                })()}
                              </div>
                            </td>

                            {/* Prawa komórka: Wiersz 1 (np. Sala) */}
                            <td
                              onClick={
                                readOnly
                                  ? undefined
                                  : () => onEditEntry(slotInfo.entry)
                              }
                              className={`p-1 ${rightDayBorder} text-center font-bold text-[11px] text-black bg-white hover:bg-amber-50 cursor-pointer border-t-2 border-t-black overflow-hidden break-words ${
                                isEntryLastSlot
                                  ? "border-b-2 border-b-black"
                                  : "border-b border-b-zinc-200"
                              }`}
                              title={`Sala: ${slotInfo.entry.room || "-"}`}
                            >
                              {slotInfo.entry.room || "-"}
                            </td>
                          </>
                        ) : (
                          // Kolejne sloty tego wpisu: renderujemy tylko prawą komórkę
                          <td
                            onClick={
                              readOnly
                                ? undefined
                                : () => onEditEntry(slotInfo.entry)
                            }
                            className={`p-1 ${rightDayBorder} text-center text-[11px] bg-white hover:bg-amber-50 cursor-pointer font-medium border-t border-t-zinc-200 overflow-hidden break-words ${
                              slotInfo.slotOffset === 1
                                ? "text-zinc-900" // Lokalizacja
                                : slotInfo.slotOffset === 2
                                  ? "text-zinc-800" // Terapia
                                  : slotInfo.slotOffset === 3
                                    ? "text-zinc-900 font-semibold" // Zlecenie / Etat / Inne
                                    : "text-zinc-700"
                            } ${isEntryLastSlot ? "border-b-2 border-b-black" : "border-b border-b-zinc-200"}`}
                            title={
                              slotInfo.slotOffset === 1
                                ? `Lokalizacja: ${slotInfo.entry.location || "-"}`
                                : slotInfo.slotOffset === 2
                                  ? `Terapia: ${slotInfo.entry.therapy || "-"}`
                                  : `Rozliczenie: ${slotInfo.entry.orderType === "etat" ? "etat" : slotInfo.entry.orderName || slotInfo.entry.orderType}`
                            }
                          >
                            {slotInfo.slotOffset === 1 ? (
                              slotInfo.entry.location || "-"
                            ) : slotInfo.slotOffset === 2 ? (
                              slotInfo.entry.therapy || "-"
                            ) : slotInfo.slotOffset === 3 ? (
                              <div className="flex flex-col items-center justify-center leading-tight">
                                <span className="font-semibold text-zinc-900">
                                  {slotInfo.entry.orderType === "etat"
                                    ? "etat"
                                    : slotInfo.entry.orderName ||
                                      slotInfo.entry.orderType}
                                </span>
                              </div>
                            ) : (
                              ""
                            )}
                          </td>
                        )
                      ) : (
                        // Pusty slot: możliwość kliknięcia i natychmiastowego dodania wpisu
                        <>
                          <td
                            onClick={
                              readOnly
                                ? undefined
                                : () => onAddAtSlot(d.id, time)
                            }
                            className={`p-1 border-r border-r-zinc-200 ${topBorderClass} ${bottomBorderClass} hover:bg-emerald-50/60 cursor-pointer group text-center transition-colors bg-white`}
                            title={`Dodaj wpis: ${d.label}, ${time}`}
                          >
                            <span className="opacity-0 group-hover:opacity-100 text-emerald-600 text-[10px] font-bold">
                              +
                            </span>
                          </td>
                          <td
                            onClick={
                              readOnly
                                ? undefined
                                : () => onAddAtSlot(d.id, time)
                            }
                            className={`p-1 ${rightDayBorder} ${topBorderClass} ${bottomBorderClass} hover:bg-emerald-50/60 cursor-pointer group text-center transition-colors bg-white`}
                            title={`Dodaj wpis: ${d.label}, ${time}`}
                          >
                            <span className="opacity-0 group-hover:opacity-100 text-emerald-600 text-[10px] font-bold">
                              +
                            </span>
                          </td>
                        </>
                      )}
                    </React.Fragment>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
