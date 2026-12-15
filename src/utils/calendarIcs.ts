import { ScheduleConfig, ScheduleEntry } from '../types';
import { DAYS_OF_WEEK } from '../types';
import { dateToIso } from './scheduleUtils';
import { safeFilePart } from './domCapture';
import { isTauri, saveBlobNative } from './tauriBridge';
import { shareTextFile } from './nativeBridge';
import {
  addDaysIso,
  daysBetweenIso,
  fromIsoDate,
  getDayIndex,
  getDayLabel,
  getWeekStartIso,
  isValidIsoDate,
  todayIso,
  toIsoDate,
} from './mobileDates';

/**
 * Generator plików kalendarza ICS (RFC 5545) dla grafiku ShiftFlow.
 *
 * Czasy zapisujemy jako „floating local time" (bez TZID i bez bloku VTIMEZONE).
 * Dzięki temu plik poprawnie otwiera Google Calendar, Apple Calendar i Outlook
 * bez dostarczania definicji strefy czasowej, a godziny zajęć zawsze są
 * interpretowane w strefie użytkownika — czyli tak, jak pracownik je odczytuje.
 */

const CRLF = '\r\n';

/** Dzień tygodnia w zapisie ICS: poniedziałek = "MO". */
const ICS_DAY_CODES = ['MO', 'TU', 'WE', 'TH', 'FR'];

/** Domyślny horyzont powtarzania: rok szkolny, czyli do końca czerwca. */
const DEFAULT_REPEAT_MONTHS = 10;

/** Zabezpieczenie przed wygenerowaniem gigantycznego pliku .ics. */
const MAX_REPEAT_WEEKS = 60;

/** Domyślny czas wyprzedzenia przypomnienia w pliku kalendarza. */
const DEFAULT_REMINDER_MINUTES = 60;

/** Zawężenie typu wpisu do posiadających poprawną datę ISO. */
function isDatedEntry(entry: ScheduleEntry): boolean {
  return isValidIsoDate(entry.date);
}

export interface IcsBuildOptions {
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  /** Data rozpoczęcia eksportu (ISO). Domyślnie: początek obowiązywania grafiku. */
  fromIso?: string;
  /** Data zakończenia powtarzania (ISO). Domyślnie: `config.validTo` albo koniec czerwca. */
  toIso?: string;
  /** Uwzględnić przypomnienie 60 minut przed zajęciami. */
  includeReminder?: boolean;
  /** Ile minut przed rozpoczęciem zajęć przypominać. */
  reminderMinutes?: number;
  /** Nazwa pliku bez rozszerzenia. */
  fileBaseName?: string;
}

export interface BuiltCalendar {
  content: string;
  filename: string;
  eventCount: number;
  /** Ostrzeżenia pokazywane pracownikowi, np. o pominiętych wpisach. */
  warnings: string[];
}

/** Ucieczka znaków specjalnych ICS: \, ; oraz znaki nowej linii. */
function escapeIcsText(value: string): string {
  return (value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Składa linię ICS z wieloma parametrami: "DTSTART;VALUE=DATE-TIME:20260309T080000".
 */
function property(name: string, value: string, params: Record<string, string> = {}): string {
  const suffix = Object.entries(params)
    .map(([key, paramValue]) => `;${key}=${paramValue}`)
    .join('');
  return `${name}${suffix}:${value}`;
}

/**
 * Zawija długie linie ICS do 75 oktetów zgodnie z RFC 5545 (§3.1).
 * Zawijanie liczy bajty UTF-8, a nie znaki — inaczej linie z polskimi
 * znakami (np. "środa", "zlecenie") przekraczałyby limit i zostały odrzucane.
 */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    // 75 minus 1 bajt na spację kontynuacji wstawianą na początku kolejnej linii.
    const limit = parts.length === 0 ? 75 : 74;
    if (currentBytes + charBytes > limit) {
      parts.push(current);
      current = char;
      currentBytes = charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current) parts.push(current);

  return parts.join(`${CRLF} `);
}

/** "08:00" + "2026-03-09" → "20260309T080000" (RFC 5545 wymaga sekund). */
function toIcsDateTime(iso: string, time: string): string {
  const compactDate = iso.replace(/-/g, '');
  const [hours = '00', minutes = '00'] = (time || '00:00').split(':');
  return `${compactDate}T${hours.padStart(2, '0')}${minutes.padStart(2, '0')}00`;
}

/**
 * Koniec dnia jako znacznik RFC 5545: "2026-06-30" + "23:59:59" → "20260630T235959".
 *
 * Osobna funkcja, bo `toIcsDateTime` przyjmuje wyłącznie format "GG:MM" i
 * dokleja sekundy — podanie jej "23:59:59" dawało "T2359590000" (17 znaków
 * zamiast 15). Parser ical.js to przełyka, ale Google Calendar i Apple Calendar
 * odrzucają całą regułę powtarzania, przez co pracownik nie dostałby w kalendarzu
 * żadnego zajęcia powtarzającego się co tydzień.
 */
function toIcsEndOfDay(iso: string): string {
  return `${iso.replace(/-/g, '')}T235959`;
}

/** Znacznik czasu wygenerowania pliku (wymagany przez RFC 5545). */
function toIcsTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Stabilny identyfikator wydarzenia — ten sam wpis zawsze dostaje to samo UID.
 * UID musi być bezpieczny dla wszystkich klientów kalendarza, dlatego
 * oczyszczamy wszystkie części (także dzień tygodnia i godzinę — inaczej
 * trafiłyby tam polskie znaki i dwukropki).
 */
function buildUid(entry: ScheduleEntry, occurrenceIso?: string): string {
  const parts = [
    safeFilePart(entry.subject || 'zajecia', 'zajecia'),
    safeFilePart(entry.day, 'dzien'),
    safeFilePart(entry.startTime, 'godz'),
    occurrenceIso ? safeFilePart(occurrenceIso, '') : safeFilePart(entry.id, 'wpis'),
  ]
    .map((part) => part.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''))
    .filter(Boolean);

  return `${parts.join('-')}@shiftflow.app`;
}

/**
 * Treść wydarzenia (SUMMARY/DESCRIPTION/LOCATION).
 *
 * Świadomie pomijamy dane rozliczeniowe: formę rozliczenia (etat / zlecenie),
 * źródła finansowania i instytucję oraz informacje o zmianach w grafiku.
 * Plik `.ics` trafia na prywatny telefon pracownika do jego kalendarza, a
 * rozliczenia i historia wersji są sprawą koordynatora — nie powinny wędrować
 * na telefon i zaśmiecać opisu każdego zajęcia. Jeśli kiedyś będzie trzeba je
 * przywrócić, wystarczy od-komentować poniższe linie.
 */
function buildEventDescription(
  entry: ScheduleEntry,
  context: { employeeName: string },
): string {
  const lines: string[] = [];

  if (context.employeeName) lines.push(context.employeeName);
  if (entry.therapy) lines.push(`Rodzaj zajęć: ${entry.therapy}`);

  return lines.join('\n');
}

/** Tytuł wydarzenia rozpoznawalny na liście telefonu. */
function buildEventSummary(entry: ScheduleEntry): string {
  const subject = entry.subject?.trim() || 'Zajęcia';
  const therapy = entry.therapy?.trim();
  return therapy ? `${subject} · ${therapy}` : subject;
}

/**
 * Wyznacza zakres dat dla wpisów powtarzalnych.
 *
 * Kolejność źródeł: jawne `fromIso`/`toIso` wygrywają, potem `validFrom`/
 * `validTo` z ustawień grafiku, a na końcu wartości domyślne.
 *
 * Uwaga: `validFrom` i `validTo` są w grafiku zapisywane jako "DD.MM.RRRR",
 * a nie w formacie ISO, dlatego przed użyciem przepuszczamy je przez
 * `dateToIso`. Bez tej normalizacji daty zostałyby uznane za niepoprawne
 * i seria zajęć objęłaby losowy zakres 10 miesięcy od dziś.
 */
function resolveRepeatRange(options: IcsBuildOptions): { fromIso: string; toIso: string } {
  const fromIso =
    (options.fromIso && isValidIsoDate(options.fromIso) ? options.fromIso : '') ||
    normalizeConfigDate(options.config.validFrom) ||
    getWeekStartIso(todayIso());

  let toIso = isValidIsoDate(options.toIso) ? options.toIso : '';
  if (!toIso) toIso = normalizeConfigDate(options.config.validTo) || '';

  if (!toIso) {
    const start = fromIsoDate(fromIso);
    if (start) {
      const end = new Date(start.getFullYear(), start.getMonth() + DEFAULT_REPEAT_MONTHS, start.getDate());
      toIso = toIsoDate(end);
    } else {
      toIso = addDaysIso(fromIso, 365);
    }
  }

  // Wpisy bez daty opisują POWTARZALNY TYDZIEŃ, więc ich pierwsze wystąpienie
  // wyliczamy jako `poniedziałek + numer dnia`. `validFrom` bywa dowolnym dniem
  // (np. 17.09.2026 to czwartek) — bez wyrównania do poniedziałku seria
  // `BYDAY=WE` dostałaby DTSTART w sobotę, przez co kalendarz pominąłby
  // pierwszy tydzień zajęć.
  const effectiveFrom = getWeekStartIso(fromIso);

  // Zabezpieczenie przed wygenerowaniem pliku z tysiącami wystąpień.
  const weeks = daysBetweenIso(effectiveFrom, toIso) / 7;
  if (weeks > MAX_REPEAT_WEEKS) {
    toIso = addDaysIso(effectiveFrom, MAX_REPEAT_WEEKS * 7);
  }

  return { fromIso: effectiveFrom, toIso };
}

/** Zamienia datę z ustawień grafiku ("DD.MM.RRRR" lub ISO) na ISO; pusta gdy niepoprawna. */
function normalizeConfigDate(value?: string): string {
  if (!value) return '';
  const iso = dateToIso(value.trim());
  return isValidIsoDate(iso) ? iso : '';
}

/**
 * Buduje pełną treść pliku .ics.
 * Wpisy z datą własną wypisywane są jako pojedyncze wydarzenia; wpisy bez daty
 * jako seria tygodniowa (RRULE) z zakresem dat z ustawień grafiku.
 */
export function buildIcsCalendar(options: IcsBuildOptions): BuiltCalendar {
  const { config, entries } = options;
  const warnings: string[] = [];
  const range = resolveRepeatRange(options);
  const employeeName = config.employeeName?.trim() || '';
  const stamp = toIcsTimestamp(new Date());

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    // PRODID identyfikuuje generator w katalogach kalendarza.
    property('PRODID', '-//ShiftFlow//Schedule Generator//PL'),
    'CALSCALE:GREGORIAN',
    property('X-WR-CALNAME', escapeIcsText(config.title || config.companyName || 'Grafik ShiftFlow')),
    'METHOD:PUBLISH',
  ];

  const validEntries = entries.filter((entry) => {
    if (entry.startTime >= entry.endTime) {
      warnings.push(
        `Pominięto wpis „${entry.subject || 'bez nazwy'}” — godzina zakończenia nie jest późniejsza od rozpoczęcia.`,
      );
      return false;
    }
    return true;
  });

  const datedEntries = validEntries.filter(isDatedEntry);
  const patternEntries = validEntries.filter((entry) => !isDatedEntry(entry));

  for (const entry of datedEntries) {
    lines.push(
      ...buildEventLines(entry, entry.date as string, { stamp, employeeName, options }),
    );
  }

  for (const entry of patternEntries) {
    const dayIndex = getDayIndex(entry.day);
    const firstOccurrence = addDaysIso(range.fromIso, dayIndex);
    // Seria zaczyna się dopiero wtedy, gdy jej pierwsze wystąpienie mieści się
    // w zakresie — inaczej powstałby event przesunięty o tygodnie.
    if (daysBetweenIso(firstOccurrence, range.toIso) < 0) continue;

    const dayCode = ICS_DAY_CODES[dayIndex] || 'MO';
    const eventLines = buildEventLines(entry, firstOccurrence, {
      stamp, employeeName, options,
    });

    // RRULE wsuwamy tuż po DTSTART/DTEND, ale przed VALARM (wymagana kolejność RFC 5545).
    const ruleIndex = eventLines.findIndex((line) => line.startsWith('DTEND'));
    const repeatRule =
      `RRULE:FREQ=WEEKLY;BYDAY=${dayCode};UNTIL=${toIcsEndOfDay(range.toIso)}`;
    eventLines.splice(ruleIndex + 1, 0, repeatRule);

    lines.push(...eventLines);
  }

  lines.push('END:VCALENDAR');

  const eventCount = datedEntries.length + patternEntries.length;
  const fileBaseName = options.fileBaseName
    ? safeFilePart(options.fileBaseName, 'grafik-shiftflow')
    : buildFileBaseName(config, range.fromIso);

  return {
    content: lines.map(foldLine).join(CRLF) + CRLF,
    // Nazwę składamy ręcznie: `safeFilePart` zamienia myślniki na podkreślenia,
    // przez co data w nazwie pliku wyglądałaby jak "2026_03_09".
    filename: `${fileBaseName}.ics`,
    eventCount,
    warnings,
  };
}

/** Zwraca linie pojedynczego VEVENT. */
function buildEventLines(
  entry: ScheduleEntry,
  occurrenceIso: string,
  context: { stamp: string; employeeName: string; options: IcsBuildOptions },
): string[] {
  const { stamp, employeeName, options } = context;
  const reminderMinutes = options.reminderMinutes ?? DEFAULT_REMINDER_MINUTES;
  const description = buildEventDescription(entry, { employeeName });
  const location = [entry.location, entry.room].filter(Boolean).join(', ');

  const eventLines: string[] = [
    'BEGIN:VEVENT',
    property('UID', buildUid(entry, isValidIsoDate(entry.date) ? undefined : occurrenceIso)),
    property('DTSTAMP', stamp),
    // Pomijamy VALUE=DATE-TIME — to wartość domyślna w RFC 5545, a parametr
    // tylko zaśmiecałby plik. Wymagany byłby wyłącznie dla wartości DATE.
    property('DTSTART', toIcsDateTime(occurrenceIso, entry.startTime)),
    property('DTEND', toIcsDateTime(occurrenceIso, entry.endTime)),
    property('SUMMARY', escapeIcsText(buildEventSummary(entry))),
    property('DESCRIPTION', escapeIcsText(description)),
  ];

  if (location) {
    eventLines.push(property('LOCATION', escapeIcsText(location)));
  }

  if (options.includeReminder) {
    // Podpisujemy alarm identyfikatorem UID — pozwala to przyszłym wersjom
    // aplikacji usunąć dokładnie ten sam przypomnienie bez usuwania innych.
    eventLines.push(
      'BEGIN:VALARM',
      property('ACTION', 'DISPLAY'),
      property(
        'DESCRIPTION',
        escapeIcsText(`Za ${reminderMinutes} min: ${buildEventSummary(entry)} (${getDayLabel(entry.day)})`),
      ),
      property('TRIGGER', `-PT${reminderMinutes}M`),
      property('X-SHIFTFLOW-UID', buildUid(entry, isValidIsoDate(entry.date) ? undefined : occurrenceIso)),
      'END:VALARM',
    );
  }

  eventLines.push('END:VEVENT');
  return eventLines;
}

/** Nazwa pliku: grafik_kowalska_2026-03-09 */
function buildFileBaseName(config: ScheduleConfig, fromIso: string): string {
  const employee = safeFilePart(config.employeeName?.trim() || 'pracownik', 'pracownik').toLowerCase();
  // Sanity check: nazwa pliku musi pozostać bezpieczna dla wszystkich systemów.
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(fromIso) ? fromIso : todayIso();
  return `grafik_${employee}_${datePart}`;
}

/**
 * Buduje plik .ics i udostępnia go użytkownikowi.
 * W środowisku natywnym zapisuje plik przez systemowe okno dialogowe,
 * w przeglądarce — przez pobranie pliku.
 */
export async function exportScheduleToIcs(options: IcsBuildOptions): Promise<BuiltCalendar> {
  const calendar = buildIcsCalendar(options);
  const blob = new Blob([calendar.content], { type: 'text/calendar;charset=utf-8' });

  if (isTauri()) {
    await saveBlobNative(calendar.filename, blob);
    return calendar;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = calendar.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Drobnostka: revokujemy URL dopiero po ticku, bo w Safari natychmiastowa
  // rewolucja przerwała pobieranie.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return calendar;
}

/**
 * Buduje plik .ics i przekazuje go do natywnego arkusza udostępniania
 * (Android: Intent chooser, iOS: UIActivityViewController).
 * Wymaga natywnego mostu zapisania pliku — implementacja w `nativeBridge.ts`.
 */
export async function shareIcsCalendar(options: IcsBuildOptions): Promise<BuiltCalendar> {
  const calendar = buildIcsCalendar(options);
  const shared = await shareTextFile(calendar.filename, calendar.content, 'text/calendar');
  return {
    ...calendar,
    warnings: shared
      ? calendar.warnings
      : [...calendar.warnings, 'Nie udało się otworzyć arkusza udostępniania.'],
  };
}

/** Liczba wydarzeń bez generowania treści — do wstępnego podsumowania w UI. */
export function countIcsEvents(entries: ScheduleEntry[]): number {
  return entries.filter((entry) => entry.startTime < entry.endTime).length;
}

/** Dni tygodnia, dla których grafik ma powtarzalne wpisy (do komunikatów w UI). */
export function listPatternDays(entries: ScheduleEntry[]): string[] {
  const days = new Set(
    entries.filter((entry) => !isValidIsoDate(entry.date)).map((entry) => entry.day),
  );
  return DAYS_OF_WEEK.filter((day) => days.has(day.id)).map((day) => day.label);
}
