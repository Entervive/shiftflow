import {
  DAYS_OF_WEEK,
  DayOfWeek,
  DayWorkHours,
  FUNDING_OPTIONS,
  FundingType,
  INDUSTRY_PRESETS,
  IndustryPresetId,
  OrderType,
  ScheduleConfig,
  ScheduleEntry,
} from '../types';

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export function generateTimeSlots(startHour: string, endHour: string, interval = 15): string[] {
  const startMin = timeToMinutes(startHour);
  const endMin = timeToMinutes(endHour);
  const slots: string[] = [];

  for (let min = startMin; min < endMin; min += interval) {
    slots.push(minutesToTime(min));
  }
  return slots;
}

export function getTodayFormatted(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

export function dateToIso(dStr: string): string {
  if (!dStr) return '';
  const match = dStr.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    return `${year}-${month}-${day}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
  return '';
}

export function isoToDateFormatted(isoStr: string): string {
  if (!isoStr) return '';
  const match = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  return isoStr;
}

export const INITIAL_CONFIG: ScheduleConfig = {
  title: 'GRAFIK PRACY',
  companyName: 'Moja Firma',
  industryPreset: 'general',
  employeeName: '',
  validFrom: getTodayFormatted(),
  employmentType: 'pełny',
  startHour: '07:00',
  endHour: '19:00',
  intervalMinutes: 15,
};

export const INITIAL_ENTRIES: ScheduleEntry[] = [];

export const SAMPLE_WOKRO_ENTRY: ScheduleEntry = {
  id: 'sample-entry-1',
  day: 'poniedziałek',
  startTime: '08:00',
  endTime: '16:00',
  subject: 'Zmiana poranna',
  room: 'Biuro',
  location: 'Siedziba główna',
  therapy: 'Zmiana podstawowa',
  orderType: 'etat',
  orderName: '',
  funding: ['BUDGET_MAIN'],
  institution: 'Dział operacyjny',
  createdAt: Date.now(),
};

export interface FundingSummaryItem {
  id: string;
  label: string;
  minutes: number;
  hours: string;
  count: number;
}

export interface InstitutionSummaryItem {
  id: string;
  label: string;
  minutes: number;
  hours: string;
  count: number;
}

export function normalizeFundingType(funding?: string): FundingType | undefined {
  if (!funding) return undefined;

  const cleaned = funding.trim();
  const mapped = cleaned === 'NFZ' ? 'DZIENNY' : cleaned === 'MEN' ? 'WWRD' : cleaned;

  if (
    [
      'BUDGET_MAIN',
      'PROJECT_EXT',
      'CLIENT_DIRECT',
      'INTERNAL',
      'PFRON',
      'DZIENNY',
      'PA',
      'WWRD',
      'WOKRO',
      'ODPLATNA',
      'LEPSZE_JUTRO_II',
      'KOLEJNY_KROK',
      'KSZTALCENIE_SPECJALNE',
      'inne',
    ].includes(mapped)
  ) {
    return mapped as FundingType;
  }
  return cleaned as FundingType;
}

export function normalizeFundingValues(
  funding?: FundingType[] | FundingType | string | string[]
): FundingType[] {
  const values = Array.isArray(funding) ? funding : funding ? [funding] : [];
  const normalized = values
    .map((value) => normalizeFundingType(String(value)))
    .filter((value): value is FundingType => Boolean(value));

  return [...new Set(normalized)];
}

export function getAxisConflicts(
  startHour: string,
  endHour: string,
  entries: ScheduleEntry[]
): ScheduleEntry[] {
  const axisStart = timeToMinutes(startHour);
  const axisEnd = timeToMinutes(endHour);

  return entries.filter((entry) => {
    const entryStart = timeToMinutes(entry.startTime);
    const entryEnd = timeToMinutes(entry.endTime);
    return entryStart < axisStart || entryEnd > axisEnd;
  });
}

export function buildAxisConflictMessage(
  startHour: string,
  endHour: string,
  conflicts: ScheduleEntry[]
): string {
  if (conflicts.length === 0) return 'Brak konfliktów godzinowych.';

  const conflictText = conflicts
    .slice(0, 4)
    .map((entry) => {
      const day = DAYS_OF_WEEK.find((d) => d.id === entry.day)?.short || entry.day;
      return `${day} ${entry.startTime}-${entry.endTime} ${entry.subject || 'wpis'}`;
    })
    .join(', ');

  const moreText = conflicts.length > 4 ? ` i ${conflicts.length - 4} więcej` : '';
  return `Nie można ustawić osi ${startHour}-${endHour}, bo ukryłaby istniejące wpisy: ${conflictText}${moreText}. Najpierw zmień godziny wpisów albo zostaw szerszy zakres.`;
}

export function calculateSummaryHours(
  entries: ScheduleEntry[],
  presetId: IndustryPresetId = 'general',
) {
  const days: DayOfWeek[] = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek'];
  const preset = INDUSTRY_PRESETS[presetId] || INDUSTRY_PRESETS.general;

  const perDay: Record<DayOfWeek, { etatMinutes: number; zlecenieMinutes: number }> = {
    poniedziałek: { etatMinutes: 0, zlecenieMinutes: 0 },
    wtorek: { etatMinutes: 0, zlecenieMinutes: 0 },
    środa: { etatMinutes: 0, zlecenieMinutes: 0 },
    czwartek: { etatMinutes: 0, zlecenieMinutes: 0 },
    piątek: { etatMinutes: 0, zlecenieMinutes: 0 },
  };

  let totalEtatMinutes = 0;
  let totalZlecenieMinutes = 0;

  // Finansowanie / budżety: startujemy od wybranego szablonu branżowego, a inne znane
  // opcje (np. z wczytanych plików) dokładamy dynamicznie przy zliczaniu wpisów.
  const fundingMap: Record<string, { label: string; minutes: number; count: number }> = {};
  for (const opt of preset.fundingOptions) {
    if (opt.id !== 'inne') {
      fundingMap[opt.id] = { label: opt.label, minutes: 0, count: 0 };
    }
  }
  const customFundingMap: Record<string, { label: string; minutes: number; count: number }> = {};
  let unassignedFundingMinutes = 0;
  let unassignedFundingCount = 0;

  // Działy / instytucje: startujemy od wybranego szablonu branżowego
  const institutionMap: Record<string, { label: string; minutes: number; count: number }> = {};
  for (const opt of preset.institutions) {
    if (opt.id !== 'inne') {
      institutionMap[opt.id] = { label: opt.label, minutes: 0, count: 0 };
    }
  }
  const customInstitutionMap: Record<string, { label: string; minutes: number; count: number }> = {};
  let unassignedInstitutionMinutes = 0;
  let unassignedInstitutionCount = 0;

  const formatHours = (minutes: number): string => {
    const hours = minutes / 60;
    if (hours === 0) return '0';
    return Number.isInteger(hours) ? hours.toString() : hours.toFixed(2);
  };

  for (const entry of entries) {
    const start = timeToMinutes(entry.startTime);
    const end = timeToMinutes(entry.endTime);
    const duration = Math.max(0, end - start);
    if (duration <= 0) continue;

    const dayKey = (entry.day || '').toLowerCase().trim() as DayOfWeek;
    const targetDay = perDay[dayKey] ? dayKey : 'poniedziałek';

    if (entry.orderType === 'etat') {
      perDay[targetDay].etatMinutes += duration;
      totalEtatMinutes += duration;
    } else {
      // zlecenie lub inne traktowane jako zlecenie/rozliczenie godzinowe w grafiku
      perDay[targetDay].zlecenieMinutes += duration;
      totalZlecenieMinutes += duration;
    }

    // Finansowanie / budżety
    const entryFunding = normalizeFundingValues(entry.funding);
    if (entryFunding.length > 0) {
      for (const fundingType of entryFunding) {
        if (fundingType === 'inne') {
          const customName = (entry.customFunding || '').trim() || 'Inne';
          if (!customFundingMap[customName]) {
            customFundingMap[customName] = { label: customName, minutes: 0, count: 0 };
          }
          customFundingMap[customName].minutes += duration;
          customFundingMap[customName].count += 1;
        } else {
          if (!fundingMap[fundingType]) {
            const knownLabel =
              FUNDING_OPTIONS.find((o) => o.id === fundingType)?.label || fundingType;
            fundingMap[fundingType] = { label: knownLabel, minutes: 0, count: 0 };
          }
          fundingMap[fundingType].minutes += duration;
          fundingMap[fundingType].count += 1;
        }
      }
    } else {
      unassignedFundingMinutes += duration;
      unassignedFundingCount += 1;
    }

    // Działy / instytucje
    if (entry.institution) {
      if (entry.institution === 'inne') {
        const customInst = (entry.customInstitution || '').trim() || 'Inne';
        if (!customInstitutionMap[customInst]) {
          customInstitutionMap[customInst] = { label: customInst, minutes: 0, count: 0 };
        }
        customInstitutionMap[customInst].minutes += duration;
        customInstitutionMap[customInst].count += 1;
      } else {
        if (!institutionMap[entry.institution]) {
          institutionMap[entry.institution] = {
            label: entry.institution,
            minutes: 0,
            count: 0,
          };
        }
        institutionMap[entry.institution].minutes += duration;
        institutionMap[entry.institution].count += 1;
      }
    } else {
      unassignedInstitutionMinutes += duration;
      unassignedInstitutionCount += 1;
    }
  }

  // Lista podsumowania finansowania
  const fundingList: FundingSummaryItem[] = [
    ...Object.entries(fundingMap).map(([id, item]) => ({
      id,
      label: item.label,
      minutes: item.minutes,
      hours: formatHours(item.minutes),
      count: item.count,
    })),
    ...Object.entries(customFundingMap).map(([id, item]) => ({
      id: `custom-${id}`,
      label: `Inne: ${item.label}`,
      minutes: item.minutes,
      hours: formatHours(item.minutes),
      count: item.count,
    })),
  ];

  // Lista podsumowania instytucji
  const institutionList: InstitutionSummaryItem[] = [
    ...Object.entries(institutionMap).map(([id, item]) => ({
      id,
      label: item.label,
      minutes: item.minutes,
      hours: formatHours(item.minutes),
      count: item.count,
    })),
    ...Object.entries(customInstitutionMap).map(([id, item]) => ({
      id: `custom-inst-${id}`,
      label: `Inne: ${item.label}`,
      minutes: item.minutes,
      hours: formatHours(item.minutes),
      count: item.count,
    })),
  ];

  return {
    perDay: days.reduce((acc, d) => {
      acc[d] = {
        etat: formatHours(perDay[d].etatMinutes),
        zlecenie: formatHours(perDay[d].zlecenieMinutes),
        etatMinutes: perDay[d].etatMinutes,
        zlecenieMinutes: perDay[d].zlecenieMinutes,
      };
      return acc;
    }, {} as Record<DayOfWeek, { etat: string; zlecenie: string; etatMinutes: number; zlecenieMinutes: number }>),
    totalEtat: formatHours(totalEtatMinutes),
    totalZlecenie: formatHours(totalZlecenieMinutes),
    totalOverall: formatHours(totalEtatMinutes + totalZlecenieMinutes),
    // Finansowanie
    fundingList,
    unassignedFunding: {
      minutes: unassignedFundingMinutes,
      hours: formatHours(unassignedFundingMinutes),
      count: unassignedFundingCount,
    },
    // Instytucje
    institutionList,
    unassignedInstitution: {
      minutes: unassignedInstitutionMinutes,
      hours: formatHours(unassignedInstitutionMinutes),
      count: unassignedInstitutionCount,
    },
  };
}

export function validateTimeRange(startTime: string, endTime: string): { valid: boolean; error?: string } {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);

  if (endMin <= startMin) {
    return { valid: false, error: 'Godzina zakończenia musi być późniejsza niż rozpoczęcia' };
  }
  if ((endMin - startMin) % 15 !== 0) {
    return { valid: false, error: 'Odstęp czasu musi być wielokrotnością 15 minut' };
  }
  return { valid: true };
}

// Check if an entry overlaps with another entry on the same day
export function hasOverlap(
  newEntry: Pick<ScheduleEntry, 'day' | 'startTime' | 'endTime'>,
  entries: ScheduleEntry[],
  excludeId?: string
): ScheduleEntry | null {
  const newStart = timeToMinutes(newEntry.startTime);
  const newEnd = timeToMinutes(newEntry.endTime);

  for (const entry of entries) {
    if (excludeId && entry.id === excludeId) continue;
    if (entry.day !== newEntry.day) continue;

    const existStart = timeToMinutes(entry.startTime);
    const existEnd = timeToMinutes(entry.endTime);

    // Overlap condition: max(start1, start2) < min(end1, end2)
    if (Math.max(newStart, existStart) < Math.min(newEnd, existEnd)) {
      return entry;
    }
  }
  return null;
}

export function formatHourTrimmed(timeStr: string): string {
  if (!timeStr) return '';
  const [h, m] = timeStr.split(':');
  const hNum = parseInt(h, 10);
  return `${hNum}:${m || '00'}`;
}

export interface DayWorkSchedule {
  etatRange: string;
  etatHours: string;
  zlecenieRange: string;
  zlecenieHours: string;
}

/** Scala przyległe przedziały czasowe (start1 <= end2 oznacza ciągłość). */
function mergeContiguousRanges(
  ranges: { start: number; end: number }[]
): { start: number; end: number }[] {
  const sorted = [...ranges]
    .filter((r) => r.start < r.end)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: { start: number; end: number }[] = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

function formatMergedRanges(ranges: { start: number; end: number }[]): string {
  return mergeContiguousRanges(ranges)
    .map(
      (r) =>
        `${formatHourTrimmed(minutesToTime(r.start))} - ${formatHourTrimmed(minutesToTime(r.end))}`
    )
    .join(', ');
}

/**
 * Calculates work hours range and duration for etat and zlecenie for each day.
 * If custom override provided, uses that; otherwise auto-calculates from entries.
 * Tylko przylegające bloki tego samego typu są scalane - przerwa (np. wpis innego
 * typu) dzieli zakres na osobne przedziały, np. "8 - 9, 10 - 11".
 */
export function calculateDayWorkSchedule(
  entries: ScheduleEntry[],
  customWorkHours?: Partial<Record<DayOfWeek, DayWorkHours>>
): Record<DayOfWeek, DayWorkSchedule> {
  const days: DayOfWeek[] = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek'];
  const summary = calculateSummaryHours(entries);

  const result: Record<DayOfWeek, DayWorkSchedule> = {
    poniedziałek: { etatRange: '', etatHours: '0', zlecenieRange: '', zlecenieHours: '0' },
    wtorek: { etatRange: '', etatHours: '0', zlecenieRange: '', zlecenieHours: '0' },
    środa: { etatRange: '', etatHours: '0', zlecenieRange: '', zlecenieHours: '0' },
    czwartek: { etatRange: '', etatHours: '0', zlecenieRange: '', zlecenieHours: '0' },
    piątek: { etatRange: '', etatHours: '0', zlecenieRange: '', zlecenieHours: '0' },
  };

  for (const day of days) {
    const dayEntries = entries.filter((e) => (e.day || '').toLowerCase() === day);
    const custom = customWorkHours?.[day];

    // Etat
    const etatEntries = dayEntries.filter((e) => e.orderType === 'etat');
    let etatRange = custom?.etatRange?.trim() || '';
    if (!etatRange && etatEntries.length > 0) {
      etatRange = formatMergedRanges(
        etatEntries.map((e) => ({
          start: timeToMinutes(e.startTime),
          end: timeToMinutes(e.endTime),
        }))
      );
    }

    // Zlecenie
    const zlecenieEntries = dayEntries.filter((e) => e.orderType !== 'etat');
    let zlecenieRange = custom?.zlecenieRange?.trim() || '';
    if (!zlecenieRange && zlecenieEntries.length > 0) {
      zlecenieRange = formatMergedRanges(
        zlecenieEntries.map((e) => ({
          start: timeToMinutes(e.startTime),
          end: timeToMinutes(e.endTime),
        }))
      );
    }

    result[day] = {
      etatRange,
      etatHours: summary.perDay[day]?.etat || '0',
      zlecenieRange,
      zlecenieHours: summary.perDay[day]?.zlecenie || '0',
    };
  }

  return result;
}
