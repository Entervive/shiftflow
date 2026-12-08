export type DayOfWeek = 'poniedziałek' | 'wtorek' | 'środa' | 'czwartek' | 'piątek';

export const DAYS_OF_WEEK: { id: DayOfWeek; label: string; short: string; colStart: number }[] = [
  { id: 'poniedziałek', label: 'Poniedziałek', short: 'Pn', colStart: 0 },
  { id: 'wtorek', label: 'Wtorek', short: 'Wt', colStart: 3 },
  { id: 'środa', label: 'Środa', short: 'Śr', colStart: 6 },
  { id: 'czwartek', label: 'Czwartek', short: 'Czw', colStart: 9 },
  { id: 'piątek', label: 'Piątek', short: 'Pt', colStart: 12 },
];

export type OrderType = 'etat' | 'zlecenie' | 'inne';

export type FundingType =
  | 'PFRON'
  | 'DZIENNY'
  | 'PA'
  | 'WWRD'
  | 'WOKRO'
  | 'ODPLATNA'
  | 'LEPSZE_JUTRO_II'
  | 'KOLEJNY_KROK'
  | 'KSZTALCENIE_SPECJALNE'
  | 'inne';

export type InstitutionType = 'Szkoła' | 'Przedszkole' | 'OWI' | 'inne';

export const FUNDING_OPTIONS: { id: FundingType; label: string; badgeColor: string }[] = [
  { id: 'PFRON', label: 'PFRON', badgeColor: 'bg-blue-100 text-blue-800 border-blue-200' },
  { id: 'DZIENNY', label: 'DZIENNY', badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { id: 'PA', label: 'PA', badgeColor: 'bg-purple-100 text-purple-800 border-purple-200' },
  { id: 'WWRD', label: 'WWRD', badgeColor: 'bg-amber-100 text-amber-800 border-amber-200' },
  { id: 'WOKRO', label: 'WOKRO', badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  { id: 'ODPLATNA', label: 'ODPŁATNA', badgeColor: 'bg-rose-100 text-rose-800 border-rose-200' },
  { id: 'LEPSZE_JUTRO_II', label: 'Lepsze jutro II', badgeColor: 'bg-teal-100 text-teal-800 border-teal-200' },
  { id: 'KOLEJNY_KROK', label: 'Kolejny krok', badgeColor: 'bg-lime-100 text-lime-800 border-lime-200' },
  { id: 'KSZTALCENIE_SPECJALNE', label: 'Kształcenie specjalne', badgeColor: 'bg-orange-100 text-orange-800 border-orange-200' },
  { id: 'inne', label: 'Inne', badgeColor: 'bg-zinc-100 text-zinc-800 border-zinc-200' },
];

export const INSTITUTION_OPTIONS: { id: InstitutionType; label: string }[] = [
  { id: 'Szkoła', label: 'Szkoła' },
  { id: 'Przedszkole', label: 'Przedszkole' },
  { id: 'OWI', label: 'OWI' },
  { id: 'inne', label: 'Inne' },
];

// "Typ zajęć" – opcje domyślne (pole 4 w modalu)
export const CLASS_TYPE_OPTIONS: string[] = [
  'przedszkole',
  'szkoła',
  'OWI',
  'Autystyczna',
];

// "Rodzaj zajęć" – opcje domyślne (pole 6 w modalu)
export const THERAPY_OPTIONS: string[] = [
  't. psychologiczna',
  't. pedagogiczna',
  't. logopedyczna',
  't. ruchem',
  'muzykoterapia',
  'hipoterapia',
  'grupa rodzic z dzieckiem',
  'grupowe zajęcia ogólnorozwijające',
];

// "Forma rozliczenia – zlecenie" – opcje domyślne nazwy zlecenia (pole 7 w modalu)
export const ORDER_NAME_OPTIONS: string[] = [
  'Lepsze Jutro',
  'WOKRO',
  'Autystyczna',
  'Dzienny',
  'WWRD',
];

export interface ScheduleEntry {
  id: string;
  day: DayOfWeek;
  startTime: string; // e.g. "08:00"
  endTime: string;   // e.g. "09:00"
  subject: string;   // e.g. "WOKRO"
  room: string;      // e.g. "8"
  location: string;  // e.g. "Capitol"
  therapy: string;   // e.g. "t. pedagogiczna"
  orderType: OrderType; // "etat", "zlecenie" or "inne"
  orderName: string; // e.g. "zlec. Lepsze Jutro" or ""
  /**
   * Konkretna data zajęć w formacie ISO "YYYY-MM-DD".
   * Pole opcjonalne — jego brak oznacza, że wpis jest częścią powtarzalnego
   * tygodniowego wzorca (dotychczasowy model grafiku). Aplikacja mobilna
   * rozwija wzorzec na konkretne dni dopiero wtedy, gdy wpis nie ma daty.
   */
  date?: string;
  // Tylko dla osoby tworzącej grafik:
  funding?: FundingType[];
  customFunding?: string;
  institution?: InstitutionType;
  customInstitution?: string;
  colorTag?: string;
  createdAt: number;
}

export interface DayWorkHours {
  etatRange?: string;
  zlecenieRange?: string;
}

export interface ScheduleConfig {
  title: string;
  employeeName: string;
  validFrom: string;
  /**
   * Data końca obowiązywania grafiku (DD.MM.YYYY). Opcjonalna — wykorzystywana
   * przez eksport do kalendarza (VEVENT z RRULE + UNTIL) i przez aplikację
   * mobilną do wyznaczania horyzontu planu.
   */
  validTo?: string;
  employmentType: string;
  startHour: string; // e.g. "07:00"
  endHour: string;   // e.g. "19:00"
  intervalMinutes: number; // default 15
  customWorkHours?: Partial<Record<DayOfWeek, DayWorkHours>>;
}

export interface UndoAction {
  id: string;
  type: 'add' | 'delete' | 'edit' | 'clear' | 'import';
  entry?: ScheduleEntry;
  previousEntries?: ScheduleEntry[];
  currentEntries?: ScheduleEntry[];
  timestamp: number;
  description: string;
}

/* -------------------------------------------------------------------------- */
/*  Dziennik zmian — strukturalny zapis tego, co faktycznie zmieniono w grafiku  */
/* -------------------------------------------------------------------------- */

export type RevisionAction =
  | 'add'
  | 'delete'
  | 'edit'
  | 'clear'
  | 'import'
  | 'save'
  | 'config'
  | 'publish';

/** Rodzaj zmiany pojedynczego wpisu. */
export type EntryChangeKind = 'added' | 'removed' | 'modified';

/** Pola wpisu monitorowane przez dziennik zmian. */
export type TrackedEntryField =
  | 'day'
  | 'date'
  | 'startTime'
  | 'endTime'
  | 'subject'
  | 'room'
  | 'location'
  | 'therapy'
  | 'orderType'
  | 'orderName'
  | 'funding'
  | 'institution';

export interface FieldChange {
  field: TrackedEntryField;
  label: string;         // polska etykieta pola, np. "Godzina rozpoczęcia"
  before?: string;       // wartość przed zmianą (sformatowana do tekstu)
  after?: string;        // wartość po zmianie
}

/**
 * Zmiana pojedynczego wpisu zapisana w rewizji. Przechowujemy wyłącznie
 * najważniejsze pola (a nie cały wpis), żeby plik .mspdion nie rósł
 * nieproporcjonalnie do liczby rewizji.
 */
export interface EntryDiff {
  kind: EntryChangeKind;
  entryId: string;
  /** Data wpisu (ISO) w chwili zmiany — pozwala powiązać zmianę z dniem. */
  date?: string;
  day?: DayOfWeek;
  startTime?: string;
  endTime?: string;
  /** Tytuł pozycji (przed lub po zmianie — zależnie od rodzaju). */
  label: string;
  fields: FieldChange[];
}

export interface ScheduleRevision {
  id: string;
  author: string;
  timestamp: string;
  summary: string;
  action?: RevisionAction;
  details?: string;
  /** Uproszczona lista zmienionych pozycji (nowy format 1.1). */
  changes?: EntryDiff[];
  /** Liczba wpisów w grafiku po zapisaniu rewizji. */
  entryCount?: number;
}
