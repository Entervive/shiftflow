import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, X } from "lucide-react";
import { MobileAgenda } from "./MobileAgenda";
import { MobileExportSheet } from "./MobileExportSheet";
import { MobileHeader } from "./MobileHeader";
import { MobileImportScreen } from "./MobileImportScreen";
import { MobileSettingsTab } from "./MobileSettingsTab";
import { MobileTabBar, MobileTabKey, TAB_BAR_HEIGHT_VAR } from "./MobileTabBar";
import { MobileWeekBar } from "./MobileWeekBar";
import {
  MobilePrefs,
  MobileSnapshot,
  clearSnapshot,
  loadPrefs,
  loadSnapshot,
  savePrefs,
  saveSnapshot,
  snapshotChangeMarkers,
  snapshotFromFile,
} from "../../utils/mobileStore";
import {
  addDaysIso,
  formatMinutesAsHours,
  fromIsoDate,
  getWeekStartIso,
  getWorkdayIndex,
  nextWorkdayIso,
  resolveEntryDate,
  todayIso,
} from "../../utils/mobileDates";
import { timeToMinutes } from "../../utils/scheduleUtils";
import { isTauri } from "../../utils/tauriBridge";
import {
  getMobileFileFilters,
  getPlatformAsync,
  isNativeMobile,
  isScheduleFileName,
  sendLocalNotification,
} from "../../utils/nativeBridge";
import { exportScheduleToIcs } from "../../utils/calendarIcs";
import { pluralWithCount } from "./mobileStyles";

/** Ile minut przed rozpoczęciem zajęć sprawdzamy, czy wysłać przypomnienie. */
const REMINDER_LOOKAHEAD_MINUTES = 30;

/**
 * Parametry adresu obsługiwane przez skróty aplikacji (PWA):
 * ?day=today    — otwarcie planu na dzisiejszy dzień,
 * ?tab=settings — otwarcie ustawień.
 */
function readInitialNavigation(): { tab: MobileTabKey; selectedDate: string | null } {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab") === "settings" ? "settings" : "schedule";
  const selectedDate = params.get("day") === "today" ? todayIso() : null;
  return { tab, selectedDate };
}

/**
 * Punkt startowy aplikacji: dzień zaznaczony i zakres tygodnia.
 *
 * Grafik ma pięć dni roboczych, więc pokazanie całego tygodnia na starcie
 * utrudnia pracownikowi znalezienie planu na ten dzień — podobnie jak
 * w systemach kadrowych domyślnie otwiera się dzisiejsza zmiana.
 * W weekend przeskakujemy na najbliższy poniedziałek, inaczej aplikacja
 * otwierałaby się na pustym dniu.
 *
 * Oba wartości liczymy wspólnie, żeby zaznaczony dzień zawsze należał do
 * pokazywanego tygodnia.
 */
function initialFocus(): { dateIso: string; weekStartIso: string } {
  const requested = readInitialNavigation().selectedDate;
  const dateIso = requested ?? nextWorkdayIso(todayIso());
  return { dateIso, weekStartIso: getWeekStartIso(dateIso) };
}

/**
 * Korzeń aplikacji mobilnej dla pracowników w ShiftFlow.
 *
 * Widok jest wyłącznie do odczytu — grafik tworzy koordynator na komputerze,
 * a pracownik otrzymuje plik grafiku (.shiftflow / .mspdion) i importuje go na telefon. Dzięki temu
 * aplikacja nie wymaga konta, serwera ani połączenia z internetem.
 */
interface MobileAppProps {
  /**
   * Grafik przekazany z zewnątrz zamiast wczytywany z pamięci urządzenia.
   * Używane przez podgląd mobilny w aplikacji na komputerze, żeby koordynator
   * zobaczył dokładnie to, co zobaczy pracownik — bez zapisu czegokolwiek
   * w pamięci przeglądarki i bez potrzeby zapisywania pliku.
   */
  initialSnapshot?: MobileSnapshot | null;
}

/**
 * Korzeń aplikacji mobilnej dla pracowników MSPDION.
 *
 * Widok jest wyłącznie do odczytu — grafik tworzy koordynator na komputerze,
 * a pracownik otrzymuje plik .mspdion i importuje go na telefonie. Dzięki temu
 * aplikacja nie wymaga konta, serwera ani połączenia z internetem.
 */
export const MobileApp: React.FC<MobileAppProps> = ({ initialSnapshot }) => {
  const initialNavigation = useRef(readInitialNavigation());
  const initialFocusRef = useRef(initialFocus());
  const isPreview = initialSnapshot !== undefined;
  const [snapshot, setSnapshot] = useState<MobileSnapshot | null>(
    isPreview ? initialSnapshot : null,
  );
  const [prefs, setPrefs] = useState<MobilePrefs>(() => loadPrefs());
  const [activeTab, setActiveTab] = useState<MobileTabKey>(initialNavigation.current.tab);
  const [weekStartIso, setWeekStartIso] = useState(initialFocusRef.current.weekStartIso);
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(
    initialFocusRef.current.dateIso,
  );
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; isError: boolean } | null>(null);
  const notifiedIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (isPreview) {
      setSnapshot(initialSnapshot ?? null);
      return;
    }
    setSnapshot(loadSnapshot());
  }, [isPreview, initialSnapshot]);

  /** W podglądzie nie zapisujemy niczego w pamięci przeglądarki. */
  const persist = useCallback(
    (next: MobileSnapshot) => {
      if (!isPreview) saveSnapshot(next);
      return next;
    },
    [isPreview],
  );

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const handleImportText = useCallback(
    (content: string, sourceName?: string) => {
      const result = snapshotFromFile(content, sourceName);
      if (!result.snapshot) {
        setError(result.error || "Nie udało się odczytać pliku grafiku.");
        return;
      }
      persist(result.snapshot);
      setSnapshot(result.snapshot);
      setError(null);

      // Po wczytaniu pliku wracamy do punktu startowego. Ustawiamy datę
      // i zakres tygodnia razem — osobno zaznaczenie potrafiło wskazać dzień
      // spoza pokazywanego tygodnia, a agenda była wtedy pusta.
      const focus = initialFocus();
      setSelectedDateIso(focus.dateIso);
      setWeekStartIso(focus.weekStartIso);

      showToast(
        `Wczytano grafik: ${result.snapshot.entries.length} pozycji.`,
      );
    },
    [showToast, persist],
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      setIsBusy(true);
      setError(null);
      try {
        const content = await file.text();
        handleImportText(content, file.name);
      } catch (readError) {
        console.error("Nie udało się odczytać pliku:", readError);
        setError("Nie udało się odczytać wybranego pliku.");
      } finally {
        setIsBusy(false);
      }
    },
    [handleImportText],
  );

/**
 * Otwiera systemowy selektor plików (Android SAF / iOS Files).
 *
 * Kluczowa sprawa: rozszerzenie `.mspdion` nie ma zarejestrowanego typu MIME
 * ani UTI, więc filtrowanie po nim ukrywa plik — na Androidzie (który filtruje
 * wyłącznie po MIME) i na iOS (gdzie wtyczka tworzy dynamiczny
 * `UTType(filenameExtension:)`). Dlatego `getMobileFileFilters()` zwraca szeroki
 * zestaw typów, a po wyboru rozszerzenie sprawdzamy sami.
 *
 * `fileAccessMode: 'copy'` kopiuje plik do pamięci aplikacji, dzięki czemu
 * `readFile` działa również wtedy, gdy system udostępnia plik przez adres
 * `content://` zamiast zwykłą ścieżkę.
 */
  const handleOpenNativePicker = useCallback(async () => {
    if (!isTauri()) {
      setError("Wybór pliku jest dostępny w aplikacji zainstalowanej na telefonie.");
      return;
    }
    setIsBusy(true);
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const platform = await getPlatformAsync();
      const mobile = platform === "android" || platform === "ios";
      const selected = await open({
        multiple: false,
        defaultPath: "grafik.shiftflow",
        fileAccessMode: "copy",
        filters: mobile
          ? await getMobileFileFilters()
          : [{ name: "Grafik ShiftFlow", extensions: ["shiftflow", "grafik", "mspdion", "json"] }],
      });
      if (typeof selected !== "string") return;

      const fileName = selected.split(/[\\/]/).pop() || "grafik.shiftflow";
      if (!isScheduleFileName(fileName)) {
        setError(
          `Wybrany plik „${fileName}” nie jest plikiem grafiku. Wybierz plik zakończony na .shiftflow, .grafik, .mspdion lub .json.`,
        );
        return;
      }

      const { readFile } = await import("@tauri-apps/plugin-fs");
      const text = new TextDecoder().decode(await readFile(selected));
      handleImportText(text, fileName);
    } catch (pickerError) {
      console.error("Nie udało się otworzyć selektora plików:", pickerError);
      setError("Nie udało się otworzyć listy plików.");
    } finally {
      setIsBusy(false);
    }
  }, [handleImportText]);

  /**
   * Przesunięcie o tydzień z zachowaniem wybranego dnia tygodnia.
   * Po przejściu na inny tydzień dotychczasowa data wypadłaby poza zakres i
   * agenda pokazałaby pustkę, więc przenosimy zaznaczenie na ten sam dzień.
   */
  const handleChangeWeek = useCallback(
    (nextWeekStart: string) => {
      setWeekStartIso(nextWeekStart);
      const current = selectedDateIso ? fromIsoDate(selectedDateIso) : null;
      setSelectedDateIso(addDaysIso(nextWeekStart, current ? getWorkdayIndex(current) : 0));
    },
    [selectedDateIso],
  );

  const handleChangePrefs = useCallback((next: MobilePrefs) => {
    setPrefs(next);
    savePrefs(next);
  }, []);

  /**
   * Zapis pliku .ics bez otwierania arkusza — przycisk „Zapisz" przy
   * timetable i pozycja w menu trzech kropek. Błędy pokazujemy w toście,
   * bo arkusz w tym trycie nie jest otwarty.
   */
  const handleSaveCalendar = useCallback(async () => {
    if (!snapshot) return;
    setIsBusy(true);
    try {
      const result = await exportScheduleToIcs({
        config: snapshot.config,
        entries: snapshot.entries,
        includeReminder: prefs.exportReminder,
      });

      if (result.warnings.length > 0) {
        showToast(result.warnings.join(" "), true);
        return;
      }

      showToast(
        `Zapisano ${result.filename} (${pluralWithCount(
          result.eventCount,
          "wydarzenie",
          "wydarzenia",
          "wydarzeń",
        )}).`,
      );
    } catch (error) {
      console.error("Błąd zapisu pliku .ics:", error);
      const detail = error instanceof Error ? error.message : String(error);
      showToast(`Nie udało się zapisać kalendarza: ${detail}`, true);
    } finally {
      setIsBusy(false);
    }
  }, [prefs.exportReminder, showToast, snapshot]);

  const handleEraseData = useCallback(() => {
    if (isPreview) {
      showToast("W podglądzie nie usuwamy danych z urządzenia.");
      return;
    }
    clearSnapshot();
    setSnapshot(null);
    setError(null);
    showToast("Grafik został usunięty z tego urządzenia.");
  }, [showToast]);

  const entries = snapshot?.entries || [];
  const changeMarkers = useMemo(() => snapshotChangeMarkers(snapshot), [snapshot]);

  /**
   * Przypomnienie o najbliższych zajęciach.
   * Sprawdzamy co minutę; powiadomienie wysyłamy tylko raz na wpis (RefSet),
   * żeby aplikacja nie zasypywała pracownika komunikatami przy każdym renderze.
   */
  useEffect(() => {
    if (!prefs.remindersEnabled || !snapshot || entries.length === 0) return;

    const checkUpcoming = () => {
      const now = new Date();
      const today = todayIso();
      const horizonMinutes =
        now.getHours() * 60 + now.getMinutes() + REMINDER_LOOKAHEAD_MINUTES;

      for (const entry of entries) {
        const date = resolveEntryDate(entry, today);
        if (date !== today) continue;

        const startMinutes = timeToMinutes(entry.startTime);
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        if (startMinutes > horizonMinutes || startMinutes <= currentMinutes) {
          continue;
        }

        const reminderId = `shift-${entry.id}-${date}-${prefs.reminderMinutes}`;
        if (notifiedIds.current.has(reminderId)) continue;

        const minutesLeft = startMinutes - currentMinutes;
        const when =
          minutesLeft >= 60
            ? `za ${formatMinutesAsHours(minutesLeft)} godz.`
            : `za ${minutesLeft} min`;

        notifiedIds.current.add(reminderId);
        sendLocalNotification({
          id: reminderId,
          title: `${when}: ${entry.subject || "zajęcia"}`,
          body: `${entry.startTime}–${entry.endTime}${
            entry.location ? ` · ${entry.location}` : ""
          }${entry.room ? ` · ${entry.room}` : ""}`,
        });
      }
    };

    checkUpcoming();
    const timer = window.setInterval(checkUpcoming, 60_000);
    return () => window.clearInterval(timer);
  }, [prefs.remindersEnabled, prefs.reminderMinutes, snapshot, entries]);

  if (!snapshot || snapshot.entries.length === 0) {
    return (
      <MobileImportScreen
        current={snapshot}
        isBusy={isBusy}
        error={error}
        onImportFile={handleImportFile}
        onImportText={handleImportText}
        onOpenNativePicker={handleOpenNativePicker}
      />
    );
  }

  const isPwa =
    !isNativeMobile() &&
    (typeof window !== "undefined" &&
      window.matchMedia?.("(display-mode: standalone)").matches === true);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-zinc-50 text-zinc-900 antialiased">
      {isPreview && (
        <div className="flex items-center gap-2 border-b border-emerald-300 bg-emerald-950 px-3 py-2 text-[11px] font-bold text-emerald-100">
          <Eye className="h-3.5 w-3.5 shrink-0" />
          Podgląd widoku pracownika — dane nie są zapisywane na urządzeniu.
        </div>
      )}

      <MobileHeader
        config={snapshot.config}
        sourceName={snapshot.sourceName}
        lastModifiedBy={snapshot.lastModifiedBy}
        lastModifiedAt={snapshot.lastModifiedAt}
        isPwa={isPwa}
        isPreview={isPreview}
        remindersEnabled={prefs.remindersEnabled}
        onToggleReminders={(value) => handleChangePrefs({ ...prefs, remindersEnabled: value })}
        onExportCalendar={() => setIsExportOpen(true)}
        onSaveCalendar={handleSaveCalendar}
        onEraseData={handleEraseData}
      />

      {/* Zapas dolny rowna wysokosc paska zakladek. Wczesniej byla stala
          wartosc (pb-20), ktora na iPhone z paskiem HOME okazywala sie za
          male i ostatnie karty pozostawaly zakryte pod paskiem.
          `overflow-hidden` na karcie Grafik: plan ma być rozciągnięty na cały
          ekran i przewijany u siebie — bez tego strona scrollowała się równolegle
          (podwójne przewijanie, „podskakiwanie” przy rotacji telefonu). */}
      <main
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        style={{ paddingBottom: `calc(var(${TAB_BAR_HEIGHT_VAR}, 4.5rem) + 0.75rem)` }}
      >
        {activeTab === "schedule" && (
          <div className="flex min-h-0 flex-1 flex-col">
            <MobileWeekBar
              weekStartIso={weekStartIso}
              entries={entries}
              selectedDateIso={selectedDateIso}
              onChangeWeek={handleChangeWeek}
              onSelectDate={setSelectedDateIso}
            />
            <MobileAgenda
              config={snapshot.config}
              entries={entries}
              weekStartIso={weekStartIso}
              selectedDateIso={selectedDateIso}
              changeMarkers={changeMarkers}
              onSelectDay={setSelectedDateIso}
            />
          </div>
        )}

        {activeTab === "settings" && (
          <MobileSettingsTab
            prefs={prefs}
            onChangePrefs={handleChangePrefs}
            hasSchedule={snapshot.entries.length > 0}
            savedAt={snapshot.savedAt}
            sourceName={snapshot.sourceName}
            onImportFile={handleImportFile}
            onOpenNativePicker={handleOpenNativePicker}
            isBusy={isBusy}
            onEraseData={handleEraseData}
          />
        )}
      </main>

      <MobileTabBar activeTab={activeTab} onChangeTab={setActiveTab} />

      <MobileExportSheet
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        config={snapshot.config}
        entries={entries}
        includeReminder={prefs.exportReminder}
        onToggleReminder={(value) => handleChangePrefs({ ...prefs, exportReminder: value })}
      />

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-sm items-center gap-2 rounded-xl border px-3 py-2.5 text-[11px] font-bold shadow-2xl ${
            toast.isError
              ? "border-rose-300 bg-rose-50 text-rose-900"
              : "border-emerald-300 bg-emerald-950 text-white"
          }`}
        >
          {toast.isError ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span className="min-w-0 flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-0.5 opacity-60"
            aria-label="Zamknij powiadomienie"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
