import { DAYS_OF_WEEK, DayOfWeek, ScheduleEntry } from '../types';

/**
 * Pomocniki dat dla aplikacji mobilnej.
 *
 * Wszystkie daty trzymamy w formacie ISO "YYYY-MM-DD" i zawsze budujemy
 * `Date` przez `new Date(r, m, d)` (konstruktor lokalny). Świadomie nie używamy
 * `new Date(iso)`, bo przeglądarki interpretują to jako UTC — w Polsce (UTC+1/+2)
 * taki zapis przesuwałby grafik o jeden dzień.
 */

const MONTHS_GENITIVE = [
  'stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca',
  'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia',
];

/** Dziesiątki dnia: 1 → "1", 21 → "21". */
function formatDayNumber(date: Date): string {
  return String(date.getDate());
}

/** Data lokalna → "YYYY-MM-DD". */
export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** "YYYY-MM-DD" → lokalny obiekt Date (bez zmiany dnia przez strefę czasową). */
export function fromIsoDate(iso: string): Date | null {
  const match = iso?.match?.(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Zabezpieczenie przed datami typu 2026-02-31, które Date "naprawia" po cichu.
  if (
    date.getFullYear() !== Number(match[1]) ||
    date.getMonth() !== Number(match[2]) - 1 ||
    date.getDate() !== Number(match[3])
  ) {
    return null;
  }
  return date;
}

/** Dzisiejsza data w formacie ISO. */
export function todayIso(): string {
  return toIsoDate(new Date());
}

/** Czy wartość jest poprawną datą ISO. */
export function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && fromIsoDate(value) !== null;
}

/** Przesuwa datę ISO o podaną liczbę dni (może być ujemna). */
export function addDaysIso(iso: string, days: number): string {
  const date = fromIsoDate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Liczba dni między dwiema datami ISO (b - a). */
export function daysBetweenIso(startIso: string, endIso: string): number {
  const start = fromIsoDate(startIso);
  const end = fromIsoDate(endIso);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** Numer dnia tygodnia wg ISO: poniedziałek = 1 … niedziela = 7. */
function isoWeekday(iso: string): number {
  const date = fromIsoDate(iso);
  if (!date) return 1;
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

/** Data początku tygodnia roboczego (poniedziałek) dla podanej daty ISO. */
export function getWeekStartIso(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso;
  const weekday = isoWeekday(iso);
  // Grafik obejmuje pon–pt, więc tydzień zaczynamy w poniedziałek tego samego tygodnia.
  date.setDate(date.getDate() - (weekday - 1));
  return toIsoDate(date);
}

/** Numer dnia tygodnia grafiku (poniedziałek = 0 … piątek = 4). */
export function getDayIndex(day: DayOfWeek): number {
  return Math.max(0, DAYS_OF_WEEK.findIndex((item) => item.id === day));
}

/**
 * Numer dnia roboczego dla podanej daty, zawsze w zakresie 0–4.
 *
 * Grafik obejmuje wyłącznie poniedziałek–piątek, a `Date.getDay()` zwraca
 * 0 dla niedzieli i 6 dla soboty. Bez ograniczenia wybór dnia wypadałby poza
 * siatkę tygodnia i agenda pokazywałaby pustkę — w weekend zamiast tego
 * pokazujemy poniedziałek, czyli najbliższy dzień pracy.
 */
export function getWorkdayIndex(date: Date): number {
  const index = date.getDay() - 1; // poniedziałek = 0
  if (index < 0 || index > 4) return 0;
  return index;
}

/**
 * Najbliższy dzień roboczy **nie wcześniejszy niż** podana data.
 *
 * W dni robocze zwraca datę bez zmian. W weekend przeskakuje na najbliższy
 * poniedziałek: sobota → +2 dni, niedziela → +1 dzień. Dzięki temu aplikacja
 * otwiera się na planie, który pracownika dotyczy, zamiast na pustym weekendzie.
 */
export function nextWorkdayIso(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso;

  const weekday = date.getDay(); // poniedziałek = 1 … niedziela = 0
  if (weekday >= 1 && weekday <= 5) return iso;

  const daysToMonday = weekday === 6 ? 2 : 1; // sobota → poniedziałek, niedziela → poniedziałek
  return addDaysIso(iso, daysToMonday);
}

/** Etykieta dnia tygodnia grafiku. */
export function getDayLabel(day: DayOfWeek): string {
  return DAYS_OF_WEEK.find((item) => item.id === day)?.label || day;
}

/** Skrócona etykieta dnia tygodnia grafiku. */
export function getDayShortLabel(day: DayOfWeek): string {
  return DAYS_OF_WEEK.find((item) => item.id === day)?.short || day;
}

/** "2026-03-09" → "09.03.2026". */
export function isoToPolishDate(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso || '';
  return `${formatDayNumber(date).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
}

/** "2026-03-09" → "9 marca 2026 r." */
export function formatDateLong(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso || '';
  return `${formatDayNumber(date)} ${MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()} r.`;
}

/** "2026-03-09" → "9 marca". */
export function formatDateDayMonth(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso || '';
  return `${formatDayNumber(date)} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

/** "2026-03-09" → "poniedziałek, 9 marca". */
export function formatDateWithDayName(iso: string): string {
  const date = fromIsoDate(iso);
  if (!date) return iso || '';
  return `${getDayLabel(dayOfWeekFromDate(date)).toLowerCase()}, ${formatDayNumber(date)} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

/** Mapuje obiekt Date na nazwę dnia tygodnia używaną w grafiku. */
export function dayOfWeekFromDate(date: Date): DayOfWeek {
  const names: DayOfWeek[] = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek'];
  const index = date.getDay() - 1;
  return index >= 0 && index < names.length ? names[index] : 'poniedziałek';
}

/** Nagłówek tygodnia: "9 – 13 marca 2026" lub "30 marca – 3 kwietnia 2026". */
export function formatWeekRange(weekStartIso: string): string {
  const start = fromIsoDate(weekStartIso);
  if (!start) return weekStartIso;
  const end = fromIsoDate(addDaysIso(weekStartIso, 4));
  if (!end) return weekStartIso;

  const sameMonth = start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  if (sameMonth) {
    return `${formatDayNumber(start)} – ${formatDayNumber(end)} ${MONTHS_GENITIVE[end.getMonth()]} ${end.getFullYear()}`;
  }
  if (sameYear) {
    return `${formatDayNumber(start)} ${MONTHS_GENITIVE[start.getMonth()]} – ${formatDayNumber(end)} ${MONTHS_GENITIVE[end.getMonth()]} ${end.getFullYear()}`;
  }
  return `${formatDateLong(weekStartIso)} – ${formatDateLong(toIsoDate(end))}`;
}

/** Zakres tygodnia jako "9.03.2026 – 13.03.2026" — używany w nagłówkach ICS. */
export function formatIsoRange(weekStartIso: string, weekEndIso: string): string {
  return `${isoToPolishDate(weekStartIso)} – ${isoToPolishDate(weekEndIso)}`;
}

/** Numer tygodnia wg ISO 8601 — pokazywany pracownikowi jako „tydzień 11”. */
export function getIsoWeekNumber(iso: string): number {
  const date = fromIsoDate(iso);
  if (!date) return 0;
  // Algorytm ISO: liczymy od czwartku bieżącego tygodnia.
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNumber = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNumber + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNumber = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNumber + 3);
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
}

/**
 * Rozwija pojedynczy wpis na konkretną datę.
 * Wpis z datą własną zwraca ją bez zmian; wpis bez daty (część tygodniowego
 * wzorca) ląduje w dniu tygodnia odpowiadającym początkowi wybranego tygodnia.
 */
export function resolveEntryDate(entry: ScheduleEntry, weekStartIso: string): string {
  if (isValidIsoDate(entry.date)) return entry.date;
  return addDaysIso(weekStartIso, getDayIndex(entry.day));
}

/** Sprawdza, czy data ISO mieści się w przedziale (końce włącznie). */
export function isDateInRange(iso: string, fromIso: string, toIso?: string): boolean {
  if (daysBetweenIso(fromIso, iso) < 0) return false;
  if (!toIso) return true;
  return daysBetweenIso(iso, toIso) >= 0;
}

export interface AgendaDay {
  dateIso: string;
  day: DayOfWeek;
  isToday: boolean;
  entries: ScheduleEntry[];
}

/** Buduje listę dni z wpisami dla wybranego tygodnia, posortowaną chronologicznie. */
export function buildAgendaForWeek(
  entries: ScheduleEntry[],
  weekStartIso: string,
): AgendaDay[] {
  const today = todayIso();
  const days: AgendaDay[] = [];

  for (let offset = 0; offset < DAYS_OF_WEEK.length; offset += 1) {
    const dateIso = addDaysIso(weekStartIso, offset);
    const dayEntries = entries
      .filter((entry) => resolveEntryDate(entry, weekStartIso) === dateIso)
      .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime));

    days.push({
      dateIso,
      day: dayOfWeekFromDate(fromIsoDate(dateIso) || new Date()),
      isToday: dateIso === today,
      entries: dayEntries,
    });
  }

  return days;
}

/** Ile godzin (w minutach) zaplanowano na dany dzień, z podziałem na formę rozliczenia. */
export function getDayMinutes(entries: ScheduleEntry[]): { etatMinutes: number; otherMinutes: number; totalMinutes: number } {
  let etatMinutes = 0;
  let otherMinutes = 0;

  for (const entry of entries) {
    const [sh, sm] = entry.startTime.split(':').map(Number);
    const [eh, em] = entry.endTime.split(':').map(Number);
    const duration = Math.max(0, (eh || 0) * 60 + (em || 0) - (sh || 0) * 60 - (sm || 0));
    if (entry.orderType === 'etat') etatMinutes += duration;
    else otherMinutes += duration;
  }

  return { etatMinutes, otherMinutes, totalMinutes: etatMinutes + otherMinutes };
}

/** "7.25" — spójne z formatowaniem godzin w desktopowej części aplikacji. */
export function formatMinutesAsHours(minutes: number): string {
  const hours = minutes / 60;
  if (hours === 0) return '0';
  return Number.isInteger(hours) ? hours.toString() : hours.toFixed(2);
}

/** Czy dany tydzień zawiera wpisy z datą własną. Pozwala aplikacji mobilnej
 * ostrzec, że grafik miesza wpisy jednorazowe z powtarzalnym wzorcem. */
export function hasDatedEntries(entries: ScheduleEntry[]): boolean {
  return entries.some((entry) => isValidIsoDate(entry.date));
}
