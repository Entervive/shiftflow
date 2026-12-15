import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  CalendarPlus,
  CloudOff,
  Download,
  FileText,
  MoreVertical,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { ScheduleConfig } from "../../types";
import { isNativeMobile } from "../../utils/nativeBridge";

/**
 * Wyciąga rok szkolny z tytułu grafiku ("GRAFIK NA ROK SZKOLNY 2025-2026").
 * Tytuł bywa różnie sformułowany, więc bierzemy pierwszą parę liczb 4-cyfrowych.
 */
function academicYear(title?: string): string | null {
  if (!title) return null;
  const match = title.match(/(\d{4})\s*[-/–]\s*(\d{2,4})/);
  if (!match) return null;
  const end = match[2].length === 2 ? `20${match[2]}` : match[2];
  return match[1] === end ? match[1] : `${match[1]}/${end}`;
}

/** Dwie litery z imienia — awatar bez zdjęcia. */
function initials(name?: string): string {
  if (!name) return "";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Skraca długą nazwę pliku, zostawiając początek i rozszerzenie. */
function shortFileName(name?: string): string {
  if (!name) return "";
  if (name.length <= 22) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot) : "";
  return `${name.slice(0, 18)}…${ext}`;
}

interface MobileHeaderProps {
  config: ScheduleConfig;
  sourceName?: string;
  lastModifiedBy?: string;
  lastModifiedAt?: string;
  /** Czy tryb podglądu w przeglądarce (PWA) — pokazujemy zachętę do instalacji. */
  isPwa: boolean;
  /** Podgląd wewnątrz aplikacji na komputerze — bez komunikatów o instalacji. */
  isPreview?: boolean;
  /** Czy przypomnienia w aplikacji są włączone. */
  remindersEnabled?: boolean;
  onToggleReminders?: (value: boolean) => void;
  onExportCalendar?: () => void;
  onSaveCalendar?: () => void;
  onEraseData?: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  config,
  sourceName,
  lastModifiedBy,
  lastModifiedAt,
  isPwa,
  isPreview = false,
  remindersEnabled = false,
  onToggleReminders,
  onExportCalendar,
  onSaveCalendar,
  onEraseData,
}) => {
  const employeeName = config.employeeName?.trim();
  const year = academicYear(config.title);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Menu zamykamy po kliknięciu poza nim i po powrocie do innej karty.
  useEffect(() => {
    if (!isMenuOpen) return;
    const close = (event: MouseEvent | TouchEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [isMenuOpen]);

  const run = (action?: () => void) => {
    setIsMenuOpen(false);
    action?.();
  };

  return (
    /* `relative z-50` trzyma nagłówek (a z nim otwarte menu) ponad warstwą
       zamykającą menu renderowaną w porcie do `document.body`. */
    <header className="relative z-50 border-b border-zinc-200/80 bg-white/90 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="flex items-center gap-3">
        {/* Awatar z inicjałami — rozpoznawalny punkt zaczepienia bez logotypu. */}
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-zinc-900 text-sm font-black text-white shadow-sm">
          {initials(employeeName) || <UserRound className="h-4.5 w-4.5" />}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-extrabold leading-tight tracking-tight text-zinc-900">
            {employeeName || "Mój grafik"}
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500">
            {year && (
              <span className="rounded-full bg-zinc-100 px-1.5 py-px text-[10px] font-bold tabular-nums text-zinc-700">
                {year}
              </span>
            )}
            {!year && <span className="truncate">{config.title?.trim() || config.companyName?.trim() || "ShiftFlow"}</span>}
          </p>
        </div>

        {/* Trzy kroki — wszystkie akcje drugorzędne, których nie chcemy
            przypinać do ekranu grafiku (plakietka Offline też tu trafiła). */}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label="Więcej opcji"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 active:bg-zinc-100"
          >
            <MoreVertical className="h-5 w-5" />
          </button>

          {isMenuOpen && (
            <>
              {/* Warstwa zamykająca menu. Bez niej dotknięcie obok menu nie tylko
                  je zamknęłoby, ale też wyzwoliłoby akcję elementu pod spodem
                  (np. przypadkowo zmieniłoby wybrany dzień). */}
              {/* Warstwa musi żyć poza nagłówkiem: jego `backdrop-blur`
                  tworzy kontekst pozycjonowania, w którym `fixed` nie obejmuje
                  już całego ekranu. Dlatego renderujemy ją w portalu. */}
              {createPortal(
                <button
                  type="button"
                  aria-label="Zamknij menu"
                  onClick={() => setIsMenuOpen(false)}
                  className="fixed inset-0 z-40 cursor-default"
                />,
                document.body,
              )}
              <div
                role="menu"
              aria-label="Opcje grafiku"
              className="absolute right-0 z-50 mt-1 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white py-1 shadow-xl"
            >
              <p className="flex items-center gap-1.5 border-b border-zinc-100 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                {isPwa ? <CloudOff className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                Grafik działa offline
              </p>

              {onExportCalendar && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => run(onExportCalendar)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-bold text-zinc-800 active:bg-zinc-100"
                >
                  <CalendarPlus className="h-4 w-4 shrink-0 text-zinc-500" />
                  Dodaj do kalendarza…
                </button>
              )}

              {onSaveCalendar && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => run(onSaveCalendar)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-bold text-zinc-800 active:bg-zinc-100"
                >
                  <Download className="h-4 w-4 shrink-0 text-zinc-500" />
                  Zapisz plik .ics
                </button>
              )}

              {onToggleReminders && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={remindersEnabled}
                  onClick={() => run(() => onToggleReminders(!remindersEnabled))}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-bold text-zinc-800 active:bg-zinc-100"
                >
                  <Bell
                    className={`h-4 w-4 shrink-0 ${remindersEnabled ? "text-amber-500" : "text-zinc-400"}`}
                  />
                  Przypomnienia
                  <span
                    className={`ml-auto rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase ${
                      remindersEnabled
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-zinc-100 text-zinc-500"
                    }`}
                  >
                    {remindersEnabled ? "Włączone" : "Wyłączone"}
                  </span>
                </button>
              )}

              {onEraseData && !isPreview && (
                <>
                  <span className="my-1 block border-t border-zinc-100" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => run(onEraseData)}
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-xs font-bold text-rose-700 active:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4 shrink-0" />
                    Usuń grafik z urządzenia
                  </button>
                </>
              )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Nazwa pliku schodzi do poziomu metadanych — w nagłówku zostaje
          imię pracownika i rok szkolny. */}
      {(sourceName || lastModifiedBy) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {sourceName && (
            <span
              title={sourceName}
              className="inline-flex max-w-[9rem] items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600"
            >
              <FileText className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{shortFileName(sourceName)}</span>
            </span>
          )}
          {lastModifiedBy && (
            <span className="text-[10px] font-medium text-zinc-400">
              wersja od {lastModifiedBy}
              {lastModifiedAt
                ? ` · ${new Date(lastModifiedAt).toLocaleDateString("pl-PL", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : ""}
            </span>
          )}
        </div>
      )}

      {!isNativeMobile() && !isPreview && (
        <p className="mt-2 text-[10px] text-zinc-400">
          {isPwa
            ? "Dodaj do ekranu głównego, aby korzystać z aplikacji bez przeglądarki."
            : "Podgląd mobilny. Aplikację na telefon zainstaluj jako aplikację webową."}
        </p>
      )}
    </header>
  );
};
