import { ScheduleConfig, ScheduleEntry, ScheduleRevision } from '../types';
import { isTauri, saveBlobNative, saveFileWithDialogNative } from './tauriBridge';

export interface ScheduleFileFormat {
  format: 'SHIFTFLOW_SCHEDULE' | 'MSPDION_SCHEDULE';
  /**
   * Wersja formatu pliku.
   * "1.0" — grafik tygodniowy bez dat i bez strukturalnego dziennika zmian.
   * "1.1" — wpis może mieć datę (ScheduleEntry.date), grafik może mieć
   *         validTo, a rewizje niosą strukturalne różnice (ScheduleRevision.changes).
   * Parser akceptuje obie wersje oraz starsze pliki .mspdion.
   */
  version: '1.0' | '1.1';
  exportedAt: string;
  generator: string;
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  revisions?: ScheduleRevision[];
  /**
   * Ostatnia wersja pliku udostępniona pracownikom w aplikacji mobilnej.
   * Pozwala aplikacji mobilnej wykryć, że dane są nowsze niż te, które ma
   * w pamięci, i zaproponować odświeżenie.
   */
  publishedAt?: string;
  /** Liczba wersji grafiku przekazanych pracownikom. */
  publishCount?: number;
}

/** Aktualna wersja formatu zapisywana przez aplikację. */
export const SCHEDULE_FORMAT_VERSION = '1.1' as const;

/** Minimalny komplet metadanych zapisywany do pliku .shiftflow. */
export type ScheduleMetadata = Pick<
  ScheduleFileFormat,
  'lastModifiedBy' | 'lastModifiedAt' | 'revisions' | 'publishedAt' | 'publishCount'
>;

export const SCHEDULE_FILE_EXTENSION = 'shiftflow';
export const SCHEDULE_ACCEPTED_EXTENSIONS = ['shiftflow', 'grafik', 'mspdion', 'json'] as const;

/**
 * Zapisuje bieżący grafik do pliku .shiftflow (JSON) przez natywny dialog Tauri lub File System Access API.
 */
export async function saveScheduleContent(
  content: string,
  suggestedName: string,
): Promise<{ success: boolean; filePath?: string; fileHandle?: FileSystemFileHandle }> {
  const normalizedName = suggestedName.endsWith('.shiftflow') || suggestedName.endsWith('.mspdion')
    ? suggestedName
    : `${suggestedName}.shiftflow`;

  if (isTauri()) {
    return saveFileWithDialogNative(normalizedName, content, 'Grafik ShiftFlow', SCHEDULE_FILE_EXTENSION);
  }

  const picker = (window as Window & {
    showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandle>;
  }).showSaveFilePicker;

  if (!picker) return { success: false };

  try {
    const handle = await picker({
      suggestedName: normalizedName,
      types: [{
        description: 'Grafik ShiftFlow',
        accept: { 'application/json': ['.shiftflow', '.grafik', '.mspdion'] },
      }],
    });
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
    return { success: true, fileHandle: handle };
  } catch {
    return { success: false };
  }
}

export async function exportToScheduleFile(
  config: ScheduleConfig,
  entries: ScheduleEntry[],
  filename?: string,
  metadata?: ScheduleMetadata,
): Promise<void> {
  const jsonString = createScheduleContent(config, entries, metadata);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const cleanName = (config.employeeName || config.companyName || 'grafik')
    .replace(/[^a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ_-]/g, '_')
    .trim();
  const cleanDate = (config.validFrom || new Date().toISOString().split('T')[0])
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const downloadName = filename || `ShiftFlow_${cleanName}_${cleanDate}.shiftflow`;

  if (isTauri()) {
    await saveBlobNative(downloadName, blob);
    return;
  }

  const link = document.createElement('a');
  link.href = url;
  link.download = downloadName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function createScheduleContent(
  config: ScheduleConfig,
  entries: ScheduleEntry[],
  metadata?: ScheduleMetadata,
): string {
  const payload: ScheduleFileFormat = {
    format: 'SHIFTFLOW_SCHEDULE',
    version: SCHEDULE_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    generator: 'ShiftFlow',
    config,
    entries,
    ...metadata,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parsuje i waliduje importowany plik .shiftflow, .grafik, .mspdion lub .json.
 */
export function parseScheduleFile(content: string): {
  success: boolean;
  error?: string;
  config?: ScheduleConfig;
  entries?: ScheduleEntry[];
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  revisions?: ScheduleRevision[];
  publishedAt?: string;
  publishCount?: number;
  version?: string;
} {
  try {
    const data = JSON.parse(content);

    const readMetadata = () => ({
      config: data.config as ScheduleConfig | undefined,
      entries: data.entries as ScheduleEntry[],
      lastModifiedBy: data.lastModifiedBy,
      lastModifiedAt: data.lastModifiedAt,
      revisions: normalizeRevisions(data.revisions),
      publishedAt: data.publishedAt,
      publishCount: typeof data.publishCount === 'number' ? data.publishCount : undefined,
      version: typeof data.version === 'string' ? data.version : undefined,
    });

    // Standardowy format ShiftFlow lub kompatybilny format MSPDION
    if (
      data &&
      typeof data === 'object' &&
      (data.format === 'SHIFTFLOW_SCHEDULE' || data.format === 'MSPDION_SCHEDULE')
    ) {
      if (!data.entries || !Array.isArray(data.entries)) {
        return { success: false, error: 'Plik nie zawiera poprawnej listy wpisów grafiku (entries).' };
      }
      return { success: true, ...readMetadata() };
    }

    // Bezpośredni obiekt z config i entries
    if (data && typeof data === 'object' && Array.isArray(data.entries)) {
      return { success: true, ...readMetadata() };
    }

    // Surowa tablica wpisów
    if (Array.isArray(data)) {
      return {
        success: true,
        entries: data,
      };
    }

    return {
      success: false,
      error: 'Nierozpoznany format pliku. Wybierz plik .shiftflow, .grafik, .mspdion lub .json utworzony w aplikacji.',
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Niepoprawny format danych';
    return {
      success: false,
      error: `Błąd podczas odczytu pliku JSON: ${msg}`,
    };
  }
}

function normalizeRevisions(value: unknown): ScheduleRevision[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const revisions = value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      id: String(item.id ?? `revision-${Math.random().toString(36).slice(2, 9)}`),
      author: String(item.author ?? 'Nie podano'),
      timestamp: String(item.timestamp ?? new Date().toISOString()),
      summary: String(item.summary ?? 'Zmiana w grafiku'),
      action: typeof item.action === 'string' ? (item.action as ScheduleRevision['action']) : undefined,
      details: typeof item.details === 'string' ? item.details : undefined,
      changes: Array.isArray(item.changes) ? (item.changes as ScheduleRevision['changes']) : undefined,
      entryCount: typeof item.entryCount === 'number' ? item.entryCount : undefined,
    }));
  return revisions.length > 0 ? revisions : undefined;
}
