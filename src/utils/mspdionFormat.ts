import { ScheduleConfig, ScheduleEntry, ScheduleRevision } from '../types';
import { isTauri, saveBlobNative, saveFileWithDialogNative } from './tauriBridge';

export interface MspdionFileFormat {
  format: 'MSPDION_SCHEDULE';
  /**
   * Wersja formatu pliku.
   * "1.0" — grafik tygodniowy bez dat i bez strukturalnego dziennika zmian.
   * "1.1" — wpis może mieć datę (ScheduleEntry.date), grafik może mieć
   *         validTo, a rewizje niosą strukturalne różnice (ScheduleRevision.changes).
   * Parser akceptuje obie wersje, więc pliki 1.0 dają się dalej otwierać.
   */
  version: '1.0' | '1.1';
  exportedAt: string;
  generator: 'Generator grafików dla MSPDION';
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
  /** Liczba wersji graficznych przekazanych pracownikom. */
  publishCount?: number;
}

/** Aktualna wersja formatu zapisywana przez aplikację. */
export const MSPDION_FORMAT_VERSION = '1.1' as const;

/** Minimalny komplet metadanych zapisywany do pliku .mspdion. */
export type MspdionMetadata = Pick<
  MspdionFileFormat,
  'lastModifiedBy' | 'lastModifiedAt' | 'revisions' | 'publishedAt' | 'publishCount'
>;


/**
 * Exports current schedule to a .mspdion JSON file
 */
export async function saveMspdionContent(
  content: string,
  suggestedName: string,
): Promise<{ success: boolean; filePath?: string; fileHandle?: FileSystemFileHandle }> {
  if (isTauri()) {
    const res = await saveFileWithDialogNative(suggestedName, content, 'Grafik MSPDION', 'mspdion');
    return res;
  }

  const picker = (window as Window & {
    showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandle>;
  }).showSaveFilePicker;

  if (!picker) return { success: false };

  try {
    const handle = await picker({
      suggestedName: suggestedName.endsWith('.mspdion') ? suggestedName : `${suggestedName}.mspdion`,
      types: [{
        description: 'Grafik MSPDION',
        accept: { 'application/json': ['.mspdion'] },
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

export async function exportToMspdionFile(
  config: ScheduleConfig,
  entries: ScheduleEntry[],
  filename?: string,
  metadata?: MspdionMetadata,
): Promise<void> {
  const jsonString = createMspdionContent(config, entries, metadata);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const cleanName = (config.employeeName || 'grafik')
    .replace(/[^a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ_-]/g, '_')
    .trim();
  const cleanDate = (config.validFrom || new Date().toISOString().split('T')[0])
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const downloadName = filename || `Grafik_MSPDION_${cleanName}_${cleanDate}.mspdion`;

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

export function createMspdionContent(
  config: ScheduleConfig,
  entries: ScheduleEntry[],
  metadata?: MspdionMetadata,
): string {
  const payload: MspdionFileFormat = {
    format: 'MSPDION_SCHEDULE',
    version: MSPDION_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    generator: 'Generator grafików dla MSPDION',
    config,
    entries,
    ...metadata,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and validates an imported .mspdion or .json file
 */
export function parseMspdionFile(content: string): {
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

    // Wspólne odczytanie metadanych dla obu rozpoznanych kształtów pliku.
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

    // Case 1: Standard .mspdion format
    if (data && typeof data === 'object' && data.format === 'MSPDION_SCHEDULE') {
      if (!data.entries || !Array.isArray(data.entries)) {
        return { success: false, error: 'Plik nie zawiera poprawnej listy wpisów grafiku (entries).' };
      }
      return { success: true, ...readMetadata() };
    }

    // Case 2: Direct object with config and entries
    if (data && typeof data === 'object' && Array.isArray(data.entries)) {
      return { success: true, ...readMetadata() };
    }

    // Case 3: Raw array of entries
    if (Array.isArray(data)) {
      return {
        success: true,
        entries: data,
      };
    }

    return {
      success: false,
      error: 'Nierozpoznany format pliku. Upewnij się, że wybierasz plik .mspdion lub .json utworzony w tym programie.',
    };
  } catch (err: any) {
    return {
      success: false,
      error: `Błąd podczas odczytu pliku JSON: ${err?.message || 'Niepoprawny format danych'}`,
    };
  }
}

/**
 * Ujednolica dziennik zmian. Starsze pliki (1.0) trzymają rewizje jako luźne
 * obiekty z `action: string`; nowsze (1.1) jako `ScheduleRevision`.
 * Odrzucamy wpisy bez wymaganych pól, żeby nie zaśmiecać widoku historii.
 */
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
