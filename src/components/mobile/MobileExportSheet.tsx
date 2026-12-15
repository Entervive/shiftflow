import React, { useMemo, useState } from "react";
import { AlertTriangle, Bell, CalendarPlus, Check, Share2, X } from "lucide-react";
import { ScheduleConfig, ScheduleEntry } from "../../types";
import {
  buildIcsCalendar,
  countIcsEvents,
  exportScheduleToIcs,
  listPatternDays,
  shareIcsCalendar,
} from "../../utils/calendarIcs";
import { hasDatedEntries, isValidIsoDate } from "../../utils/mobileDates";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, pluralWithCount } from "./mobileStyles";

interface MobileExportSheetProps {
  isOpen: boolean;
  onClose: () => void;
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  /** Czy dołączyć przypomnienia (alarmy VALARM) do wydarzeń. */
  includeReminder: boolean;
  onToggleReminder: (value: boolean) => void;
}

export const MobileExportSheet: React.FC<MobileExportSheetProps> = ({
  isOpen,
  onClose,
  config,
  entries,
  includeReminder,
  onToggleReminder,
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState<{ message: string; isError: boolean } | null>(null);

  // Zakres eksportu ustala generator na podstawie `validFrom` / `validTo`
  // grafiku, a nie tygodnia oglądanego na ekranie — pracownik ma dostać
  // cały grafik na rok szkolny, a nie tylko wybrany tydzień.
  const buildOptions = useMemo(
    () => ({
      config,
      entries,
      includeReminder,
    }),
    [config, entries, includeReminder],
  );

  const preview = useMemo(() => {
    if (!isOpen) return null;
    return buildIcsCalendar(buildOptions);
  }, [isOpen, buildOptions]);

  const datedCount = useMemo(
    () => entries.filter((entry) => isValidIsoDate(entry.date)).length,
    [entries],
  );
  const patternCount = entries.length - datedCount;
  const patternDays = useMemo(() => listPatternDays(entries), [entries]);

  if (!isOpen) return null;

  const runExport = async (mode: "save" | "share") => {
    setIsBusy(true);
    setStatus(null);
    try {
      const result = mode === "share"
        ? await shareIcsCalendar(buildOptions)
        : await exportScheduleToIcs(buildOptions);

      if (result.warnings.length > 0) {
        setStatus({
          message: result.warnings.join(' '),
          isError: true,
        });
        return;
      }

      setStatus({
        message: mode === "share"
          ? `Wybierz w arkuszu „Kalendarz”, aby dodać ${pluralWithCount(result.eventCount, "wydarzenie", "wydarzenia", "wydarzeń")}.`
          : `Zapisano ${result.filename}.`,
        isError: false,
      });
    } catch (error) {
      // Komunikat z błędu pokazujemy w całości — bez niego użytkownik
      // widziałby tylko „nie udało się", nie wiedząc, co poszło nie tak
      // (brak uprawnień, nieudany zapis, anulowanie arkusza).
      console.error("Błąd eksportu do kalendarza:", error);
      const detail = error instanceof Error ? error.message : String(error);
      setStatus({
        message: `Nie udało się wyeksportować kalendarza: ${detail}`,
        isError: true,
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs">
      <div
        id="mobile-export-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Eksport grafiku do kalendarza"
        className="w-full max-w-lg rounded-t-3xl border-t border-zinc-200 bg-zinc-50 pb-[env(safe-area-inset-bottom)] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-black text-zinc-900">
              <CalendarPlus className="h-5 w-5 text-zinc-500" />
              Dodaj grafik do kalendarza
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">
              {preview?.filename || "grafik.ics"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 active:bg-zinc-100"
            aria-label="Zamknij"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="max-h-[70vh] space-y-3 overflow-y-auto px-4 py-3">
          <section className="rounded-xl border border-zinc-200 bg-white p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">
              Co trafi do kalendarza
            </p>
            <ul className="mt-1.5 space-y-1 text-xs text-zinc-700">
              <li className="flex items-center justify-between gap-2">
                <span>Wydarzeń</span>
                <span className="font-bold tabular-nums">{preview?.eventCount ?? 0}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>Jednorazowych (z datą)</span>
                <span className="font-bold tabular-nums">{datedCount}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>Powtarzalnych co tydzień</span>
                <span className="font-bold tabular-nums">{patternCount}</span>
              </li>
              {patternDays.length > 0 && (
                <li className="pt-1 text-[11px] text-zinc-500">
                  Powtarzalne dni: {patternDays.join(", ")}
                </li>
              )}
            </ul>
          </section>

          {hasDatedEntries(entries) && patternCount > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Grafik miesza wpisy jednorazowe z powtarzalnym tygodniowo wzorcem.
              Wzorzec zostanie wyeksportowany jako seria tygodniowa obejmująca okres
              obowiązywania grafiku.
            </p>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3">
            <input
              type="checkbox"
              checked={includeReminder}
              onChange={(event) => onToggleReminder(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-zinc-900"
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-900">
                <Bell className="h-3.5 w-3.5 text-amber-500" />
                Dodaj przypomnienie 60 minut przed zajęciami
              </span>
              <span className="mt-0.5 block text-[11px] text-zinc-500">
                Alarm zapisujemy w pliku kalendarza — przypomni o nim aplikacja
                kalendarza na telefonie, nawet gdy aplikacja ShiftFlow jest zamknięta.
              </span>
            </span>
          </label>

          {status && (
            <p
              role="status"
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                status.isError
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
              }`}
            >
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {status.message}
            </p>
          )}

          {preview && preview.warnings.length > 0 && (
            <details className="rounded-xl border border-zinc-200 bg-white px-3 py-2">
              <summary className="cursor-pointer text-[11px] font-bold text-zinc-700">
                {pluralWithCount(preview.warnings.length, "Pominięty wpis", "Pominięte wpisy", "Pominiętych wpisów")}
              </summary>
              <ul className="mt-1.5 space-y-1 text-[11px] text-zinc-500">
                {preview.warnings.map((warning) => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            </details>
          )}

          <div className="space-y-2">
            <button
              type="button"
              disabled={isBusy || entries.length === 0}
              onClick={() => runExport("share")}
              className={BUTTON_PRIMARY}
            >
              <Share2 className="h-4 w-4" />
              Udostępnij do kalendarza
            </button>
            <button
              type="button"
              disabled={isBusy || entries.length === 0}
              onClick={() => runExport("save")}
              className={BUTTON_SECONDARY}
            >
              <CalendarPlus className="h-4 w-4" />
              Zapisz plik .ics ({pluralWithCount(countIcsEvents(entries), "wydarzenie", "wydarzenia", "wydarzeń")})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
