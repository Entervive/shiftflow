import React, { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, MapPin } from "lucide-react";
import { ScheduleEntry } from "../../types";
import { timeToMinutes } from "../../utils/scheduleUtils";
import { EntryChangeMarker } from "../../utils/changeLog";
import { formatMinutesAsHours } from "../../utils/mobileDates";

/**
 * Widok rozkładu dnia w stylu timetable.
 *
 * Zamiast listy karty układanej jedna pod drugą, pozycje są rozmieszczone
 * na pionowej osi czasu: kolumna z godzinami po lewej, a karty zajęć mają
 * wysokość proporcjonalną do trwania i przerwy między nimi są zachowane.
 * Dzięki temu od razu widać, kiedy jest wolne.
 */

interface MobileTimetableProps {
  entries: ScheduleEntry[];
  /** Dolna krawędź osi czasu (minuty od północy). */
  axisStartMinutes: number;
  axisEndMinutes: number;
  changeMarkers: Map<string, EntryChangeMarker>;
  /** Czy to dzisiejszy dzień — wtedy rysujemy wskaźnik „teraz”. */
  isToday: boolean;
  /** Czy przy pozycji pokazać przycisk „Ostatnia zmiana”. */
  showChangeDetails?: boolean;
  /**
   * Rozciągnij oś na całą dostępną wysokość. Gdy widzimy jeden dzień, plan ma
   * zająć cały ekran — wtedy skala pionowa dobierana jest do wysokości
   * kontenera, a nie stała na minutę.
   */
  fill?: boolean;
}

/** Wysokość w pikselach przypadająca na jedną minutę zajęć. */
const PIXELS_PER_MINUTE = 1.15;
/** Minimalna wysokość karty — żeby zmieściły się tytuł i dwie linie opisu. */
const MIN_CARD_HEIGHT = 76;
/**
 * Skala pionowa w trybie `fill` nigdy nie schodzi poniżej stałej — inaczej przy
 * krótkim grafiku (kilka zajęć w krótkim oknie) oś rozciągałaby się absurdalnie.
 */
const MIN_FILL_PIXELS_PER_MINUTE = 1.15;
/** Odstęp między kartami, gdy rozkład jest ciasny. */
const CARD_GAP = 8;
/**
 * Zapas u góry i dołu w trybie `fill`. Pierwsza i ostatnia podpisana godzina
 * są centrowane na swoim znaczniku, więc bez zapasu ktoś by je uciął.
 */
const AXIS_EDGE_PADDING = 12;

interface PlacedEntry {
  entry: ScheduleEntry;
  top: number;
  height: number;
}

/**
 * Rozmieszcza pozycje na osi czasu.
 *
 * Wysokość karty jest proporcjonalna do czasu trwania, ale nie mniejsza niż
 * `MIN_CARD_HEIGHT` — inaczej długi tytuł nachodziłby na sąsiednią pozycję.
 * Pozycja nigdy nie zaczyna się wyżej niż kończy poprzednia, więc układ
 * pozostaje czytelny nawet przy rozjeżdżających się godzinach.
 */
function layoutEntries(
  entries: ScheduleEntry[],
  axisStartMinutes: number,
  pixelsPerMinute: number,
): PlacedEntry[] {
  const placed: PlacedEntry[] = [];
  let cursor = 0;

  for (const entry of entries) {
    const start = timeToMinutes(entry.startTime);
    const end = timeToMinutes(entry.endTime);

    const timeTop = Math.max(0, (start - axisStartMinutes) * pixelsPerMinute);
    const naturalHeight = Math.max(
      MIN_CARD_HEIGHT,
      Math.max(0, end - start) * pixelsPerMinute,
    );

    const top = Math.max(timeTop, cursor);
    placed.push({ entry, top, height: naturalHeight });
    cursor = top + naturalHeight + CARD_GAP;
  }

  return placed;
}

export const MobileTimetable: React.FC<MobileTimetableProps> = ({
  entries,
  axisStartMinutes,
  axisEndMinutes,
  changeMarkers,
  isToday,
  showChangeDetails = false,
  fill = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [availableHeight, setAvailableHeight] = useState<number | null>(null);

  // W trybie `fill` wysokość kontenera zależy od ekranu (rotation, pasek
  // przeglądarki, safe area), więc mierzymy ją i dobieramy skalę osi.
  useEffect(() => {
    if (!fill) {
      setAvailableHeight(null);
      return;
    }
    const element = containerRef.current;
    if (!element) return;

    const measure = () => setAvailableHeight(element.clientHeight || null);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fill]);

  const axisSpanMinutes = Math.max(1, axisEndMinutes - axisStartMinutes);
  // W trybie `fill` z pomniejszamy dostępny obszar o zapas na skrajne podpisy,
  // inaczej 08:00 i 12:00 zostałyby przycięte o połowę na krawędziach.
  const usableHeight =
    fill && availableHeight ? Math.max(0, availableHeight - AXIS_EDGE_PADDING * 2) : null;
  const pixelsPerMinute =
    usableHeight !== null
      ? Math.max(MIN_FILL_PIXELS_PER_MINUTE, usableHeight / axisSpanMinutes)
      : PIXELS_PER_MINUTE;
  /** Odstęp w px od góry kontenera do początku osi. */
  const axisOffset = fill && availableHeight ? AXIS_EDGE_PADDING : 0;

  const placed = useMemo(
    () => layoutEntries(entries, axisStartMinutes, pixelsPerMinute),
    [entries, axisStartMinutes, pixelsPerMinute],
  );

  /** Linie siatki: co godzinę mocniejsze, co pół godziny subtelniejsze. */
  const gridLines = useMemo(() => {
    const lines: { top: number; weight: "hour" | "half" }[] = [];
    const firstHalf = Math.ceil((axisStartMinutes / 60) * 2);
    const lastHalf = Math.floor((axisEndMinutes / 60) * 2);
    for (let step = firstHalf; step <= lastHalf; step += 1) {
      const minutes = (step / 2) * 60;
      if (minutes < axisStartMinutes || minutes > axisEndMinutes) continue;
      lines.push({ top: (minutes - axisStartMinutes) * pixelsPerMinute, weight: step % 2 === 0 ? "hour" : "half" });
    }
    return lines;
  }, [axisStartMinutes, axisEndMinutes, pixelsPerMinute]);

  /** Godziny do oznaczenia na osi. */
  const hourMarks = useMemo(() => {
    const firstHour = Math.ceil(axisStartMinutes / 60);
    const lastHour = Math.floor(axisEndMinutes / 60);
    const marks: { label: string; top: number }[] = [];

    for (let hour = firstHour; hour <= lastHour; hour += 1) {
      marks.push({
        label: `${String(hour).padStart(2, "0")}:00`,
        top: (hour * 60 - axisStartMinutes) * pixelsPerMinute,
      });
    }
    return marks;
  }, [axisStartMinutes, axisEndMinutes, pixelsPerMinute]);

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-10 text-center">
        <Clock3 className="mx-auto h-6 w-6 text-zinc-300" />
        <p className="mt-2 text-xs font-bold text-zinc-600">Dzień wolny</p>
        <p className="mt-0.5 text-[11px] text-zinc-400">
          Brak zajęć w tym dniu.
        </p>
      </div>
    );
  }

  const contentHeight =
    placed.length > 0 ? placed[placed.length - 1].top + placed[placed.length - 1].height : 0;
  const totalHeight = Math.max(axisSpanMinutes * pixelsPerMinute, contentHeight);

  // Wskaźnik „teraz" — rysujemy go przed pozycją, która w tej chwili trwa.
  // `now` pochodzi z zegara odświeżanego co 15 s: bez tego linia stałaby
  // w miejscu, w którym zespół się zalogował, i nie przesuwała się w ciągu dnia.
  const now = useNowMinutes();
  const ongoing = isToday
    ? placed.find(
        ({ entry }) =>
          timeToMinutes(entry.startTime) <= now &&
          now < timeToMinutes(entry.endTime),
      )
    : undefined;
  const hasStartedToday =
    isToday && placed.length > 0 && now >= timeToMinutes(placed[0].entry.startTime);
  const nowTop = ongoing
    ? ongoing.top
    : hasStartedToday
      ? (now - axisStartMinutes) * pixelsPerMinute
      : null;

  const axis = (
    <div className="relative" style={{ height: totalHeight }}>
      {/* Oś czasu */}
      <div
        className="absolute left-0 w-11"
        aria-hidden="true"
        style={{ top: axisOffset, bottom: axisOffset }}
      >
        {hourMarks.map((mark) => (
          <span
            key={mark.label}
            className="absolute right-2 -translate-y-1/2 text-[11px] font-semibold tabular-nums text-zinc-400"
            style={{ top: mark.top }}
          >
            {mark.label}
          </span>
        ))}
        <span className="absolute inset-y-0 right-0 w-px bg-zinc-200" />
      </div>

      {/* Siatka czasu — linia co godzinę oraz delikatna na pół godziny.
          To ona sprawia, że przerwy między zajęciami są czytelne na pierwszy
          rzut oka, bez liczenia różnicy godzin. */}
      <div className="absolute left-12 right-0" style={{ top: axisOffset, bottom: axisOffset }} aria-hidden="true">
        {gridLines.map((line) => (
          <span
            key={`${line.top}-${line.weight}`}
            className={`absolute inset-x-0 ${line.weight === "hour" ? "h-px bg-zinc-200/80" : "h-px bg-zinc-100"}`}
            style={{ top: line.top }}
          />
        ))}
      </div>

      {/* Pozycje */}
      <div
        className="absolute left-12 right-0"
        style={{ top: axisOffset, bottom: axisOffset }}
      >
        {placed.map(({ entry, top, height }, index) => (
          <TimetableCard
            key={entry.id}
            entry={entry}
            position={index + 1}
            top={top}
            height={height}
            marker={changeMarkers.get(entry.id)}
            isOngoing={
              isToday &&
              now >= timeToMinutes(entry.startTime) &&
              now < timeToMinutes(entry.endTime)
            }
            showChangeDetails={showChangeDetails}
          />
        ))}
      </div>

      {/* Wskaźnik bieżącej godziny — przebiega przez całą szerokość osi i
          przesuwa się wraz z upływem czasu (patrz `useNowMinutes`). */}
      {nowTop !== null && (
        <div
          className="pointer-events-none absolute left-11 right-1 z-20 flex items-center"
          style={{ top: nowTop + axisOffset }}
          role="separator"
          aria-label="Aktualna godzina"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]" />
          </span>
          <span className="h-[2px] flex-1 bg-gradient-to-r from-emerald-500/70 via-emerald-400/70 to-emerald-400/20" />
          <span className="ml-1 rounded-full bg-emerald-600 px-1.5 py-px text-[9px] font-black tabular-nums tracking-wide text-white shadow-sm">
            {formatClock(now)}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div
      id="mobile-timetable"
      ref={containerRef}
      className={fill ? "relative min-h-0 flex-1" : "relative"}
      style={fill ? undefined : { height: totalHeight }}
    >
      {/* W trybie `fill` wysokosc kontenera dyktuje flex, a zawartosc moze byc
          wyzsza niz ekran (pozioma orientacja, krótki grafik) — wtedy scrollujemy
          wewnątrz, zamiast ucinać karty. */}
      {fill ? <div className="no-scrollbar h-full overflow-y-auto">{axis}</div> : axis}
    </div>
  );
};

interface TimetableCardProps {
  entry: ScheduleEntry;
  position: number;
  top: number;
  height: number;
  marker?: EntryChangeMarker;
  isOngoing: boolean;
  showChangeDetails: boolean;
}

const TimetableCard: React.FC<TimetableCardProps> = ({
  entry,
  position,
  top,
  height,
  marker,
  isOngoing,
  showChangeDetails,
}) => (
  <article
    className={`group absolute inset-x-0 overflow-hidden rounded-2xl bg-white transition-shadow ${
      isOngoing
        ? "shadow-[0_2px_6px_rgba(5,150,105,0.18),0_14px_34px_-18px_rgba(5,150,105,0.65)] ring-1 ring-emerald-300/70"
        : marker
          ? "shadow-[0_1px_2px_rgba(24,24,27,0.05),0_10px_26px_-16px_rgba(24,24,27,0.35)]"
          : "shadow-[0_1px_2px_rgba(24,24,27,0.04),0_8px_22px_-16px_rgba(24,24,27,0.3)]"
    }`}
    style={{ top, minHeight: height }}
  >
    {/* Pasek akcentu przy lewej krawędzi — subtelny, bez ostrej ramki. */}
    {isOngoing && (
      <span className="absolute inset-y-0 left-0 w-[3px] bg-emerald-500" aria-hidden="true" />
    )}
    {marker && !isOngoing && (
      <span className="absolute inset-y-0 left-0 w-[3px] bg-amber-400" aria-label="Pozycja zmieniona" />
    )}

    <div className="flex items-start gap-2.5 py-2.5 pl-3.5 pr-2.5">
      <div className="min-w-0 flex-1">
        {/* Plakietki stanu nad tytułem — kolejność od najważniejszej. */}
        {(isOngoing || marker) && (
          <div className="mb-1 flex flex-wrap items-center gap-1">
            {isOngoing && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 py-px pl-1.5 pr-2 text-[9px] font-extrabold uppercase tracking-wider text-emerald-800">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                Trwa teraz
              </span>
            )}
            {marker && (
              <span
                className="inline-flex items-center rounded-full bg-amber-100 py-px pl-1.5 pr-2 text-[9px] font-extrabold uppercase tracking-wider text-amber-800"
                title={
                  showChangeDetails
                    ? `Zmieniono ${new Date(marker.revision.timestamp).toLocaleString("pl-PL", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })} · ${marker.revision.author}`
                    : undefined
                }
              >
                Zmieniono
              </span>
            )}
          </div>
        )}

        {/* Nazwa zajęć — najmocniejszy element hierarchii typograficznej. */}
        <h4 className="truncate text-[13.5px] font-extrabold leading-tight tracking-tight text-zinc-900">
          {entry.subject || "Zajęcia"}
        </h4>

        {/* Czas — średnia waga, wyrównane cyfry. */}
        <p className="mt-1 text-[12px] font-bold tabular-nums text-zinc-600">
          {entry.startTime} – {entry.endTime}
        </p>

        {/* Miejsce i terapia — najmniejszy, wyciszony tekst. */}
        {(entry.location || entry.room) && (
          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-medium text-zinc-400">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {[entry.location, entry.room].filter(Boolean).join(" · ")}
            </span>
          </p>
        )}
        {entry.therapy && (
          <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-400">
            {entry.therapy}
          </p>
        )}
      </div>

      {/* Numer pozycji jako dyskretna plakietka, nie wielka wyblakła cyfra. */}
      <span
        aria-label={`Pozycja ${position}`}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold tabular-nums ${
          isOngoing ? "bg-emerald-600 text-white" : "bg-zinc-100 text-zinc-500"
        }`}
      >
        {position}
      </span>
    </div>
  </article>
);

function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Jak długo czekamy na odświeżenie zegara. */
const CLOCK_TICK_MS = 15_000;

/**
 * Bieżąca godzina odświeżana co 15 sekund.
 *
 * Bez tego komponent przeliczał pozycję linii „teraz" tylko przy ponownym
 * renderowaniu (np. przewinięciu lub zmianie dnia) — w praktyce linia
 * zatrzymywała się i nie biegła z czasem.
 */
function useNowMinutes(): number {
  const [now, setNow] = useState(nowMinutes);

  useEffect(() => {
    const id = window.setInterval(() => setNow(nowMinutes()), CLOCK_TICK_MS);
    // Ustawienie zegara na telefonie (zmiana strefy, ręczna zmiana czasu)
    // też musi natychmiast przesunąć wskaźnik.
    const onVisibility = () => {
      if (document.visibilityState === "visible") setNow(nowMinutes());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return now;
}

function formatClock(minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

export { formatMinutesAsHours, MapPin };