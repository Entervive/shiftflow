import React, { useState, useRef, useEffect } from "react";
import {
  Plus,
  RotateCcw,
  Settings,
  FileSpreadsheet,
  Printer,
  Sparkles,
  Calendar,
  Trash2,
  Download,
  Upload,
  ChevronDown,
  PieChart,
  Home,
  FolderOpen,
  History,
  ShieldCheck,
  Loader2,
  Save,
  CalendarPlus,
  Smartphone,
} from "lucide-react";
import { ScheduleConfig, ScheduleEntry, UndoAction } from "../types";
import { calculateSummaryHours } from "../utils/scheduleUtils";

interface HeaderBarProps {
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  lastUndoAction: UndoAction | null;
  onOpenAddModal: () => void;
  onUndo: () => void;
  onOpenConfigModal: () => void;
  onSaveFile?: () => void;
  onExportMspdion: () => void;
  onExportSchedulePdf: () => void;
  onOpenImportModal: () => void;
  onExportFundingPdf: () => void;
  /** Generuje plik kalendarza .ics dla pracownika. */
  onExportIcs?: () => void;
  /** Otwiera widok aplikacji mobilnej (?view=mobile). */
  onOpenMobilePreview?: () => void;
  onPrint: () => void;
  isPrinting?: boolean;
  isExportingPdf?: boolean;
  onClearAll: () => void;
  showCoordinatorPanel?: boolean;
  onToggleCoordinatorPanel?: () => void;
  readOnly?: boolean;
  onBackToStart?: () => void;
  onBackToFolder?: () => void;
  showChangeLog?: boolean;
  onToggleChangeLog?: () => void;
  onOpenRodo?: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  config,
  entries,
  lastUndoAction,
  onOpenAddModal,
  onUndo,
  onOpenConfigModal,
  onSaveFile,
  onExportMspdion,
  onExportSchedulePdf,
  onOpenImportModal,
  onExportFundingPdf,
  onExportIcs,
  onOpenMobilePreview,
  onPrint,
  isPrinting = false,
  isExportingPdf = false,
  onClearAll,
  showCoordinatorPanel = false,
  onToggleCoordinatorPanel,
  readOnly = false,
  onBackToStart,
  onBackToFolder,
  showChangeLog = false,
  onToggleChangeLog,
  onOpenRodo,
}) => {
  const summary = calculateSummaryHours(entries, config.industryPreset || "general");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="bg-white border-b border-zinc-200 sticky top-0 z-30 shadow-xs print:hidden">
      {/* Top Bar */}
      <div className="max-w-7xl mx-auto px-4 py-2 sm:px-6 flex items-center justify-between gap-4">
        {/* Brand, Navigation & Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Szybki powrót do Folderu lub Startu */}
          {onBackToFolder ? (
            <button
              type="button"
              onClick={onBackToFolder}
              className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-900 transition-colors hover:bg-indigo-100 shrink-0"
              title="Wróć do folderu z grafikami"
            >
              <FolderOpen className="h-3.5 w-3.5 text-indigo-700" />
              <span>Folder</span>
            </button>
          ) : onBackToStart ? (
            <button
              type="button"
              onClick={onBackToStart}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 shrink-0"
              title="Wróć do ekranu startowego"
            >
              <Home className="h-3.5 w-3.5 text-zinc-600" />
              <span>Start</span>
            </button>
          ) : null}

          {onBackToFolder && onBackToStart && (
            <button
              type="button"
              onClick={onBackToStart}
              className="p-1.5 rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 transition-colors shrink-0"
              title="Przejdź do ekranu startowego"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="w-8 h-8 rounded-lg bg-zinc-900 text-white flex items-center justify-center font-bold shadow-2xs shrink-0">
            <Calendar className="w-4 h-4" />
          </div>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-zinc-900 leading-tight truncate">
              {config.companyName?.trim()
                ? `${config.companyName.trim()} — ShiftFlow`
                : "ShiftFlow"}
            </h1>
            <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5 truncate">
              <span>
                Oś: {config.startHour} – {config.endHour}
              </span>
              {config.employeeName && (
                <>
                  <span className="mx-1.5">•</span>
                  <span>
                    Pracownik:{" "}
                    <strong className="text-zinc-700 font-semibold">
                      {config.employeeName}
                    </strong>
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Action Groups */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Grupa 1: Akcje edycji */}
          {!readOnly && (
            <div className="flex items-center gap-1.5">
              <button
                id="btn-add-entry-main"
                onClick={onOpenAddModal}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors"
                title="Dodaj nowy wpis do grafiku"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Dodaj wpis</span>
              </button>

              <button
                id="btn-undo-main"
                onClick={onUndo}
                disabled={!lastUndoAction}
                title={
                  lastUndoAction
                    ? `Cofnij: ${lastUndoAction.description}`
                    : "Brak akcji do cofnięcia"
                }
                className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  lastUndoAction
                    ? "bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900"
                    : "bg-zinc-50 text-zinc-400 border-zinc-200 cursor-not-allowed opacity-50"
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cofnij</span>
              </button>
            </div>
          )}

          {/* Separator */}
          <div className="h-5 w-px bg-zinc-200 mx-0.5" />

          {/* Grupa 2: Drukuj i Menu Plik / Eksport */}
          <div className="flex items-center gap-1.5">
            {!readOnly && (
              <button
                id="btn-print"
                onClick={onPrint}
                disabled={isPrinting}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-800/70 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors cursor-pointer disabled:cursor-wait"
                title="Drukuj grafik (format A4 w poziomie, 1 strona)"
              >
                {isPrinting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                <span>{isPrinting ? "Drukuję..." : "Drukuj"}</span>
              </button>
            )}

            {/* Menu Plik / Eksport */}
            <div className="relative" ref={menuRef}>
              <button
                id="btn-export-menu"
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-300 text-zinc-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                title="Zarządzaj plikiem, importem i eksportem"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-600" />
                <span>Plik</span>
                <ChevronDown className="w-3 h-3 text-zinc-500" />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 mt-1 w-64 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 py-1.5 animate-in fade-in slide-in-from-top-1 text-xs">
                  <div className="px-3 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    Plik grafiku (.shiftflow)
                  </div>

                  {!readOnly && onSaveFile && (
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        onSaveFile();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-zinc-100 text-zinc-800 flex items-start gap-2.5 transition-colors cursor-pointer"
                    >
                      <Save className="w-4 h-4 text-zinc-700 shrink-0 mt-0.5" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <strong className="block text-zinc-900">
                            Zapisz zmiany
                          </strong>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            (⌘S)
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          Zapisz aktualny stan na dysku
                        </span>
                      </div>
                    </button>
                  )}

                  {!readOnly && (
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        onOpenImportModal();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-zinc-100 text-zinc-800 flex items-start gap-2.5 transition-colors"
                    >
                      <Upload className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-zinc-900">
                          Importuj grafik (.shiftflow)
                        </strong>
                        <span className="text-[11px] text-zinc-500">
                          Wczytaj plik z komputera
                        </span>
                      </div>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportMspdion();
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-indigo-50 text-zinc-800 flex items-start gap-2.5 transition-colors"
                  >
                    <Download className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-zinc-900">
                        Zapisz plik (.shiftflow)
                      </strong>
                      <span className="text-[11px] text-zinc-500">
                        Format do edycji i archiwum
                      </span>
                    </div>
                  </button>

                  <div className="border-t border-zinc-100 my-1"></div>
                  <div className="px-3 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    Eksport do PDF
                  </div>

                  <button
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportSchedulePdf();
                    }}
                    disabled={isExportingPdf}
                    className="w-full px-3 py-2 text-left hover:bg-zinc-100 text-zinc-800 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-4 h-4 text-zinc-700 shrink-0 mt-0.5 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4 text-zinc-700 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <strong className="block text-zinc-900">
                        {isExportingPdf ? "Generowanie PDF..." : "Grafik (PDF)"}
                      </strong>
                      <span className="text-[11px] text-zinc-500">
                        Pobierz arkusz A4 w poziomie (1 strona)
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setShowExportMenu(false);
                      onExportFundingPdf();
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-amber-50 text-zinc-800 flex items-start gap-2.5 transition-colors"
                  >
                    <PieChart className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-zinc-900">
                        Rozliczenia (PDF)
                      </strong>
                      <span className="text-[11px] text-zinc-500">
                        Finansowanie i podsumowanie godzin
                      </span>
                    </div>
                  </button>

                  <div className="border-t border-zinc-100 my-1"></div>
                  <div className="px-3 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    Aplikacja mobilna
                  </div>

                  {onExportIcs && (
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        onExportIcs();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-emerald-50 text-zinc-800 flex items-start gap-2.5 transition-colors"
                    >
                      <CalendarPlus className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-zinc-900">
                          Kalendarz (.ics)
                        </strong>
                        <span className="text-[11px] text-zinc-500">
                          Zajęcia z przypomnieniami na telefon pracownika
                        </span>
                      </div>
                    </button>
                  )}

                  {onOpenMobilePreview && (
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        onOpenMobilePreview();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-emerald-50 text-zinc-800 flex items-start gap-2.5 transition-colors"
                    >
                      <Smartphone className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-zinc-900">
                          Podgląd mobilny
                        </strong>
                        <span className="text-[11px] text-zinc-500">
                          Jak pracownik zobaczy grafik na telefonie
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Separator */}
          <div className="h-5 w-px bg-zinc-200 mx-0.5" />

          {/* Grupa 3: Narzędzia, RODO i Ustawienia */}
          <div className="flex items-center gap-1">
            {onToggleChangeLog && (
              <button
                type="button"
                onClick={onToggleChangeLog}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showChangeLog
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                }`}
                title="Dziennik zmian"
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Zmiany</span>
              </button>
            )}

            {onOpenRodo && (
              <button
                type="button"
                onClick={onOpenRodo}
                className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 transition-colors"
                title="Informacje RODO i czyszczenie danych"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                <span className="hidden xl:inline">RODO</span>
              </button>
            )}

            {!readOnly && (
              <button
                id="btn-settings"
                onClick={onOpenConfigModal}
                className="p-1.5 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-700 rounded-lg transition-colors"
                title="Ustawienia grafiku (godziny, tytuł)"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            {!readOnly && entries.length > 0 && (
              <button
                id="btn-clear-all"
                onClick={onClearAll}
                className="p-1.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-lg transition-colors"
                title="Wyczyść wszystkie wpisy"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sub Bar: Summary Metrics & Coordinator toggle */}
      <div className="bg-zinc-50 border-t border-zinc-200 px-4 py-2 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between text-xs text-zinc-600 gap-2">
          <div className="flex items-center gap-3">
            <span className="font-bold text-zinc-900">
              Podsumowanie tygodnia:
            </span>
            <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">
              Łącznie:{" "}
              <strong className="text-zinc-950">{summary.totalOverall}h</strong>
            </span>
            <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">
              Etat:{" "}
              <strong className="text-zinc-950">{summary.totalEtat}h</strong>
            </span>
            <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">
              Zlecenie:{" "}
              <strong className="text-zinc-950">
                {summary.totalZlecenie}h
              </strong>
            </span>
            <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">
              Wpisy: <strong className="text-zinc-950">{entries.length}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onToggleCoordinatorPanel && (
              <button
                type="button"
                onClick={onToggleCoordinatorPanel}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                  showCoordinatorPanel
                    ? "bg-blue-100 border-blue-300 text-blue-900"
                    : "bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-600"
                }`}
                title="Włącz/wyłącz wewnętrzny panel koordynatora z finansowaniem i instytucjami"
              >
                <PieChart className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {showCoordinatorPanel
                    ? "Ukryj panel koordynatora"
                    : "Panel koordynatora (finansowanie)"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
