import {
  DAYS_OF_WEEK,
  EntryDiff,
  EntryChangeKind,
  FieldChange,
  FUNDING_OPTIONS,
  OrderType,
  ScheduleEntry,
  ScheduleRevision,
  TrackedEntryField,
} from '../types';
import { normalizeFundingValues } from './scheduleUtils';

/**
 * Polskie etykiety pól wpisu. Pojawiają się w dzienniku zmian widoczonym
 * dla pracownika, więc muszą być zrozumiałe bez znajomości modelu danych.
 */
const FIELD_LABELS: Record<TrackedEntryField, string> = {
  day: 'Dzień tygodnia',
  date: 'Data',
  startTime: 'Godzina rozpoczęcia',
  endTime: 'Godzina zakończenia',
  subject: 'Podmiot / zajęcia',
  room: 'Typ zajęć',
  location: 'Miejsce',
  therapy: 'Rodzaj terapii',
  orderType: 'Forma rozliczenia',
  orderName: 'Nazwa zlecenia',
  funding: 'Źródła finansowania',
  institution: 'Instytucja',
};

/** Kolejność, w jakiej różnice są pokazywane pracownikowi. */
const FIELD_ORDER: TrackedEntryField[] = [
  'date',
  'day',
  'startTime',
  'endTime',
  'subject',
  'room',
  'location',
  'therapy',
  'orderType',
  'orderName',
  'funding',
  'institution',
];

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  etat: 'etat',
  zlecenie: 'zlecenie',
  inne: 'inne',
};

/** Zamienia wartość pola wpisu na tekst zrozumiały dla pracownika. */
function formatFieldValue(field: TrackedEntryField, value: unknown): string {
  if (value === undefined || value === null || value === '') return '';

  switch (field) {
    case 'day': {
      const day = String(value);
      return DAYS_OF_WEEK.find((d) => d.id === day)?.label || day;
    }
    case 'date':
      return formatIsoDateShort(String(value));
    case 'orderType':
      return ORDER_TYPE_LABELS[value as OrderType] || String(value);
    case 'funding': {
      const labels = normalizeFundingValues(value as never)
        .map((id) => FUNDING_OPTIONS.find((option) => option.id === id)?.label || id);
      return labels.length > 0 ? labels.join(', ') : 'brak';
    }
    case 'institution': {
      const institution = String(value);
      if (institution === 'inne') return 'inne';
      return institution;
    }
    default:
      return String(value);
  }
}

/** Data ISO "2026-03-09" → "09.03.2026" (bez tworzenia obiektu Date). */
function formatIsoDateShort(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

/** Zbiera różnice wartości jednego wpisu, pomijając pola techniczne. */
export function diffEntryFields(
  before: ScheduleEntry | undefined,
  after: ScheduleEntry | undefined,
): FieldChange[] {
  const changes: FieldChange[] = [];

  for (const field of FIELD_ORDER) {
    const beforeValue = before ? (before[field] as unknown) : undefined;
    const afterValue = after ? (after[field] as unknown) : undefined;

    const beforeText = formatFieldValue(field, beforeValue);
    const afterText = formatFieldValue(field, afterValue);

    // `funding` jest tablicą — porównujemy po wyrównanej reprezentacji tekstowej,
    // dzięki czemu brak wartości i pusta tablica nie liczą się jako zmiana.
    if (beforeText === afterText) continue;

    changes.push({
      field,
      label: FIELD_LABELS[field],
      before: beforeText || undefined,
      after: afterText || undefined,
    });
  }

  return changes;
}

/** Buduje zwięzły opis zmiany jednego pola, np. "Godzina rozpoczęcia: 08:00 → 09:00". */
export function describeFieldChange(change: FieldChange): string {
  if (change.before && change.after) {
    return `${change.label}: ${change.before} → ${change.after}`;
  }
  if (change.after) return `${change.label}: dodano „${change.after}”`;
  if (change.before) return `${change.label}: usunięto „${change.before}”`;
  return change.label;
}

/** Zwięzły opis całej zmiany wpisu, np. "WOKRO — Godzina rozpoczęcia: 08:00 → 09:00". */
export function describeEntryDiff(diff: EntryDiff): string {
  const fields = diff.fields.map(describeFieldChange);
  if (fields.length === 0) {
    const when = diff.date ? formatIsoDateShort(diff.date) : diff.day || '';
    const time = diff.startTime ? ` ${diff.startTime}-${diff.endTime}` : '';
    return `${diff.label}${when ? ` (${when}${time})` : ''}`;
  }
  return `${diff.label} — ${fields.join(', ')}`;
}

/**
 * Porównuje dwie listy wpisów i zwraca listę zmian wprowadzonych pomiędzy nimi.
 * Dopasowanie po `id`, więc kolejność wpisów w grafiku nie ma znaczenia.
 * Zmiany czysto kosmetyczne (kolejność, `createdAt`) są pomijane.
 *
 * Dla wpisów dodanych i usuniętych `fields` jest puste — pracownik widzi
 * komplet danych pozycji (dzień, godziny, tytuł) w nagłówku zmiany, więc
 * wyliczanie wszystkich pól z etykietą „dodano” tylko zaśmiecałoby historię.
 * Pole po polu ma sens wyłącznie przy modyfikacji.
 */
export function diffEntries(
  before: ScheduleEntry[],
  after: ScheduleEntry[],
): EntryDiff[] {
  const beforeById = new Map(before.map((entry) => [entry.id, entry]));
  const afterById = new Map(after.map((entry) => [entry.id, entry]));
  const diffs: EntryDiff[] = [];

  for (const [id, entry] of afterById) {
    const previous = beforeById.get(id);
    if (!previous) {
      diffs.push({
        kind: 'added' as EntryChangeKind,
        entryId: id,
        date: entry.date,
        day: entry.day,
        startTime: entry.startTime,
        endTime: entry.endTime,
        label: entry.subject || 'Nowy wpis',
        fields: [],
      });
      continue;
    }

    const fields = diffEntryFields(previous, entry);
    if (fields.length === 0) continue;

    diffs.push({
      kind: 'modified' as EntryChangeKind,
      entryId: id,
      // Do zmiany bierzemy nową datę/dzień — pracownik widzi pozycję tam,
      // gdzie ostatecznie ona jest, a nie tam, gdzie była.
      date: entry.date || previous.date,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
      label: entry.subject || previous.subject || 'Wpis',
      fields,
    });
  }

  for (const [id, entry] of beforeById) {
    if (afterById.has(id)) continue;
    diffs.push({
      kind: 'removed' as EntryChangeKind,
      entryId: id,
      date: entry.date,
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
      label: entry.subject || 'Usunięty wpis',
      fields: [],
    });
  }

  return diffs;
}

/** Polska etykieta rodzaju zmiany — używana w widoku historii. */
export function describeChangeKind(kind: EntryChangeKind): string {
  switch (kind) {
    case 'added':
      return 'Dodano';
    case 'removed':
      return 'Usunięto';
    default:
      return 'Zmieniono';
  }
}

/**
 * Buduje pełną rewizję na podstawie różnicy między wpisami.
 * Zwraca `null`, jeśli w grafiku nic się nie zmieniło — dzięki temu
 * nie zaśmiecamy historii pustymi wpisami po każdym zapisie.
 */
export function buildRevisionFromDiff(options: {
  author: string;
  action: ScheduleRevision['action'];
  entriesBefore: ScheduleEntry[];
  entriesAfter: ScheduleEntry[];
  configChanged?: boolean;
  extraDetails?: string;
  /** Ile wpisów opisać szczegółowo — reszta trafia do zbiorczej liczby. */
  maxDiffs?: number;
}): ScheduleRevision | null {
  const {
    author,
    action,
    entriesBefore,
    entriesAfter,
    configChanged = false,
    extraDetails,
    maxDiffs = 20,
  } = options;

  const diffs = diffEntries(entriesBefore, entriesAfter);
  if (diffs.length === 0 && !configChanged) return null;

  const counts = {
    added: diffs.filter((d) => d.kind === 'added').length,
    removed: diffs.filter((d) => d.kind === 'removed').length,
    modified: diffs.filter((d) => d.kind === 'modified').length,
  };

  const summaryParts: string[] = [];
  if (counts.added) summaryParts.push(`dodano ${counts.added}`);
  if (counts.removed) summaryParts.push(`usunięto ${counts.removed}`);
  if (counts.modified) summaryParts.push(`zmieniono ${counts.modified}`);
  if (configChanged) summaryParts.push('zaktualizowano ustawienia');

  const revision: ScheduleRevision = {
    id: `revision-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author,
    timestamp: new Date().toISOString(),
    summary: summaryParts.length > 0 ? summaryParts.join(', ') : 'Zapisano grafik',
    action,
    details: extraDetails,
    changes: diffs.slice(0, maxDiffs),
    entryCount: entriesAfter.length,
  };

  const omitted = diffs.length - revision.changes!.length;
  if (omitted > 0) {
    revision.details = [revision.details, `… oraz ${omitted} kolejnych zmian`]
      .filter(Boolean)
      .join('. ');
  }

  return revision;
}

export interface EntryChangeMarker {
  revision: ScheduleRevision;
  kind: EntryChangeKind;
  /** Opis konkretnej zmiany tego wpisu w danej rewizji. */
  summary: string;
}

/**
 * Buduje mapę `id wpisu → ostatnia rewizja, która go dotknęła`.
 * Aplikacja mobilna używa jej do oznaczania pozycji zmienionych
 * względem poprzedniej wersji graficznej.
 */
export function buildEntryChangeMarkers(
  revisions: ScheduleRevision[],
): Map<string, EntryChangeMarker> {
  const markers = new Map<string, EntryChangeMarker>();

  for (const revision of revisions) {
    for (const change of revision.changes || []) {
      if (!change?.entryId) continue;
      markers.set(change.entryId, {
        revision,
        kind: change.kind,
        summary: describeEntryDiff(change),
      });
    }
  }

  return markers;
}
