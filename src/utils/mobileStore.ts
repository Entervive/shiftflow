import { ScheduleConfig, ScheduleEntry, ScheduleRevision } from '../types';
import { INITIAL_CONFIG, INITIAL_ENTRIES } from './scheduleUtils';
import { ScheduleFileFormat, parseScheduleFile } from './scheduleFormat';
import { buildEntryChangeMarkers } from './changeLog';

/**
 * Magazyn danych grafiku na urządzeniu pracownika.
 *
 * Aplikacja mobilna jest w pełni offline: po pierwszym zaimportowaniu pliku
 * .shiftflow / .mspdion trzyma komplet danych w localStorage i nie wymaga sieci ani konta.
 * Zapis jest wersjonowany, żeby migracja między formatami nie gubiła historii.
 */

const STORAGE_KEY = 'shiftflow_mobile_snapshot';
const LEGACY_STORAGE_KEY = 'mspdion_mobile_snapshot';
const STORAGE_VERSION = 1;

/** Ustawienia powiadomień — trzymane osobno, żeby nie mieszały się z grafikiem. */
const PREFS_KEY = 'shiftflow_mobile_prefs';
const LEGACY_PREFS_KEY = 'mspdion_mobile_prefs';

export interface MobileSnapshot {
  storageVersion: number;
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  revisions: ScheduleRevision[];
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  publishedAt?: string;
  publishCount?: number;
  /** Nazwa pliku źródłowego — pokazywana pracownikowi w nagłówku. */
  sourceName?: string;
  /** Kiedy grafik zapisano na urządzeniu (ISO). */
  savedAt: string;
  /** Znacznik czasu ostatniej rewizji, którą pracownik już przejrzał. */
  lastSeenRevisionAt?: string;
}

export interface MobilePrefs {
  /** Czy powiadomienia o podejściu zajęć są włączone. */
  remindersEnabled: boolean;
  /** Ile minut przed rozpoczęciem zajęć przypominać. */
  reminderMinutes: number;
  /** Godzina rozpoczęcia codziennego przypomnienia o sprawdzeniu grafiku. */
  dailyDigestHour: number;
  /** Zapisany wybór zakresu eksportu do kalendarza. */
  exportReminder: boolean;
  lastExportedAt?: string;
}

/** Domyślne ustawienia — przypomnienie 60 minut przed zajęciami. */
export const DEFAULT_PREFS: MobilePrefs = {
  remindersEnabled: false,
  reminderMinutes: 60,
  dailyDigestHour: 18,
  exportReminder: true,
};

function emptySnapshot(): MobileSnapshot {
  return {
    storageVersion: STORAGE_VERSION,
    config: INITIAL_CONFIG,
    entries: INITIAL_ENTRIES,
    revisions: [],
    savedAt: new Date().toISOString(),
  };
}

/** Wczytuje zapisany grafik z pamięci urządzenia. */
export function loadSnapshot(): MobileSnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MobileSnapshot>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.entries)) {
      return null;
    }
    const snapshot: MobileSnapshot = {
      ...emptySnapshot(),
      ...parsed,
      storageVersion: STORAGE_VERSION,
    };
    if (!localStorage.getItem(STORAGE_KEY)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    }
    return snapshot;
  } catch (error) {
    console.warn('Nie udało się odczytać zapisanego grafiku:', error);
    return null;
  }
}

/** Zapisuje grafik w pamięci urządzenia. */
export function saveSnapshot(snapshot: MobileSnapshot): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...snapshot, storageVersion: STORAGE_VERSION }));
    return true;
  } catch (error) {
    console.warn('Nie udało się zapisać grafiku na urządzeniu:', error);
    return false;
  }
}

/** Trwałe usunięcie danych z urządzenia (RODO art. 17). */
export function clearSnapshot(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(LEGACY_PREFS_KEY);
  } catch (error) {
    console.warn('Nie udało się usunąć danych z urządzenia:', error);
  }
}

/** Wczytuje ustawienia aplikacji mobilnej. */
export function loadPrefs(): MobilePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY) || localStorage.getItem(LEGACY_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<MobilePrefs>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Zapisuje ustawienia aplikacji mobilnej. */
export function savePrefs(prefs: MobilePrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (error) {
    console.warn('Nie udało się zapisać ustawień:', error);
  }
}

/** Znacznik czasu najnowszej rewizji w zbiorze. */
function latestRevisionTimestamp(revisions: ScheduleRevision[]): string | undefined {
  const timestamps = revisions
    .map((revision) => Date.parse(revision.timestamp))
    .filter((value) => !Number.isNaN(value));
  if (timestamps.length === 0) return undefined;
  return new Date(Math.max(...timestamps)).toISOString();
}

/** Buduje zrzut ekranu z treści pliku grafiku. */
export function snapshotFromFile(
  content: string,
  sourceName?: string,
): { snapshot?: MobileSnapshot; error?: string } {
  const parsed = parseScheduleFile(content);
  if (!parsed.success || !parsed.entries) {
    return { error: parsed.error || 'Nie udało się odczytać pliku grafiku.' };
  }

  const revisions = parsed.revisions || [];
  // Znacznik "ostatnio przeczytane" musi przeżyć podmianę pliku.
  // Gdybyśmy go zerowali przy każdym imporcie, pracownik nigdy nie zobaczyłby
  // plakietki "nowe zmiany" — nie ma bowiem punktu odniesienia dla wcześniejszych
  // wersji. Przy pierwszym imporcie przyjmujemy za punkt odniesienia najnowszą
  // rewizję właśnie wczytanego pliku: historii sprzed tego momentu pracownik
  // nie oglądał, więc nie powinna zasypywać go powiadomieniami.
  const previous = loadSnapshot();
  const lastSeenRevisionAt =
    previous?.lastSeenRevisionAt ?? latestRevisionTimestamp(revisions);

  const snapshot: MobileSnapshot = {
    storageVersion: STORAGE_VERSION,
    config: parsed.config || { ...INITIAL_CONFIG, employeeName: '' },
    entries: parsed.entries,
    revisions,
    lastModifiedBy: parsed.lastModifiedBy,
    lastModifiedAt: parsed.lastModifiedAt,
    publishedAt: parsed.publishedAt,
    publishCount: parsed.publishCount,
    sourceName,
    savedAt: new Date().toISOString(),
    lastSeenRevisionAt,
  };

  return { snapshot };
}

/** Zrzut ekranu z obiektu pliku (używane w widoku podglądu desktopowego). */
export function snapshotFromFileFormat(
  payload: ScheduleFileFormat,
  sourceName?: string,
): MobileSnapshot {
  return {
    storageVersion: STORAGE_VERSION,
    config: payload.config,
    entries: payload.entries,
    revisions: payload.revisions || [],
    lastModifiedBy: payload.lastModifiedBy,
    lastModifiedAt: payload.lastModifiedAt,
    publishedAt: payload.publishedAt,
    publishCount: payload.publishCount,
    sourceName,
    savedAt: new Date().toISOString(),
  };
}

/** Czy na urządzeniu jest zapisany jakikolwiek grafik. */
export function hasSnapshot(): boolean {
  return loadSnapshot() !== null;
}


/** Mapowanie `id wpisu → ostatnia zmiana`, do oznaczania pozycji w agendzie. */
export function snapshotChangeMarkers(snapshot: MobileSnapshot | null) {
  return buildEntryChangeMarkers(snapshot?.revisions || []);
}

