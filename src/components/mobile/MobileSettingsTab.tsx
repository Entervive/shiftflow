import React, { useEffect, useRef, useState } from "react";
import { Bell, BellOff, FolderOpen, ShieldCheck, Trash2, Upload, WifiOff } from "lucide-react";
import { MobilePrefs } from "../../utils/mobileStore";
import {
  getFileInputAccept,
  getNotificationPermission,
  isNativeMobile,
  requestNotificationPermission,
} from "../../utils/nativeBridge";
import { BUTTON_ACCENT, BUTTON_SECONDARY, CARD_SECTION } from "./mobileStyles";

interface MobileSettingsTabProps {
  prefs: MobilePrefs;
  onChangePrefs: (prefs: MobilePrefs) => void;
  /** Czy grafik jest zapisany na urządzeniu (pokazuje przycisk aktualizacji). */
  hasSchedule: boolean;
  savedAt?: string;
  sourceName?: string;
  /** Wczytanie pliku .mspdion przez standardowy wybór pliku (działa wszędzie). */
  onImportFile: (file: File) => void;
  /** Selektor plików systemu (Android SAF / iOS Files). */
  onOpenNativePicker: () => void;
  isBusy: boolean;
  onEraseData: () => void;
}

const REMINDER_CHOICES = [15, 30, 60, 120];

export const MobileSettingsTab: React.FC<MobileSettingsTabProps> = ({
  prefs,
  onChangePrefs,
  hasSchedule,
  savedAt,
  sourceName,
  onImportFile,
  onOpenNativePicker,
  isBusy,
  onEraseData,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [permission, setPermission] = useState<"granted" | "denied" | "default" | "unsupported">(
    "default",
  );

  useEffect(() => {
    let cancelled = false;
    getNotificationPermission().then((value) => {
      if (!cancelled) setPermission(value);
    });
    return () => {
      cancelled = true;
    };
  }, [prefs.remindersEnabled]);

  const toggleReminders = async (enabled: boolean) => {
    if (!enabled) {
      onChangePrefs({ ...prefs, remindersEnabled: false });
      return;
    }

    let current = await getNotificationPermission();
    if (current === "default") {
      current = await requestNotificationPermission();
    }
    setPermission(current);
    onChangePrefs({ ...prefs, remindersEnabled: current === "granted" });
  };

  return (
    <div className="space-y-4 px-4 py-4">
      {/* POZIOM 1 · Powiadomienia */}
      <section className={CARD_SECTION}>
        <header className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-600">
            <Bell className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-[13px] font-extrabold tracking-tight text-zinc-900">
            Powiadomienia
          </h2>
        </header>

        <div className="divide-y divide-zinc-100">
          <div className="flex items-start justify-between gap-3 pb-3">
            <span className="min-w-0">
              <span className="block text-[13px] font-bold text-zinc-800">
                Powiadomienia o podejściu zajęć
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">
                Działają, gdy aplikacja jest otwarta. Powiadomienia w tle zapewnia
                kalendarz telefonu.
              </span>
            </span>
            <Toggle
              checked={prefs.remindersEnabled}
              onChange={toggleReminders}
              label="Powiadomienia o podejściu zajęć"
            />
          </div>

          {permission === "denied" && (
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
              <BellOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Powiadomienia są zablokowane w ustawieniach systemu — zmień to w
              ustawieniach telefonu dla aplikacji Grafik MSPDION.
            </p>
          )}

          <div className="py-3">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Ile wcześniej uprzedzić
            </p>
            {/* Segmenty w jednym, zaokrąglonym kontenerze — spójne z paskiem tygodni. */}
            <div className="flex rounded-xl bg-zinc-100 p-0.5">
              {REMINDER_CHOICES.map((minutes) => {
                const isActive = prefs.reminderMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => onChangePrefs({ ...prefs, reminderMinutes: minutes })}
                    aria-pressed={isActive}
                    className={`flex-1 rounded-[0.625rem] py-1.5 text-[11px] font-bold transition-all ${
                      isActive
                        ? "bg-white text-zinc-900 shadow-[0_1px_2px_rgba(24,24,27,0.08)]"
                        : "text-zinc-500"
                    }`}
                  >
                    {minutes >= 60 ? `${minutes / 60} godz.` : `${minutes} min`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start justify-between gap-3 pt-3">
            <span className="min-w-0">
              <span className="block text-[13px] font-bold text-zinc-800">
                Alarm w pliku kalendarza
              </span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-500">
                Dołącza przypomnienie do wydarzeń podczas eksportu do kalendarza.
              </span>
            </span>
            <Toggle
              checked={prefs.exportReminder}
              onChange={(value) => onChangePrefs({ ...prefs, exportReminder: value })}
              label="Alarm w pliku kalendarza"
            />
          </div>
        </div>
      </section>

      {/* POZIOM 2 · Dane grafiku */}
      <section className={CARD_SECTION}>
        <header className="mb-3 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-zinc-600">
            <FolderOpen className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-[13px] font-extrabold tracking-tight text-zinc-900">
            Dane grafiku
          </h2>
        </header>

        {hasSchedule ? (
          <dl className="mb-3 space-y-2 rounded-xl bg-zinc-50 px-3 py-2.5 text-xs">
            {sourceName && <InfoRow label="Plik" value={sourceName} />}
            <InfoRow
              label="Zapisano"
              value={
                savedAt
                  ? new Date(savedAt).toLocaleString("pl-PL", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "—"
              }
            />
          </dl>
        ) : (
          <p className="mb-3 rounded-xl bg-zinc-50 px-3 py-2.5 text-[11px] text-zinc-500">
            Nie wczytano jeszcze grafiku.
          </p>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isBusy}
            className={BUTTON_ACCENT}
          >
            <Upload className="h-4 w-4" />
            {isBusy ? "Wczytywanie…" : "Wczytaj plik .mspdion"}
          </button>

          {/* Selektor systemowy ma sens tylko w aplikacji zainstalowanej —
              w PWA zwykły wybór pliku działa tak samo dobrze. */}
          {isNativeMobile() && (
            <button
              type="button"
              onClick={onOpenNativePicker}
              disabled={isBusy}
              className={BUTTON_SECONDARY}
            >
              <FolderOpen className="h-4 w-4" />
              Otwórz z pamięci telefonu
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          // Na telefonach atrybut `accept` z nieznanym rozszerzeniem `.mspdion`
          // powoduje, że system w ogóle nie pokazuje pliku — dlatego tam
          // celowo przyjmujemy wszystko, a nazwę sprawdzamy po wyborze.
          accept={getFileInputAccept(isNativeMobile())}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImportFile(file);
            // Resetujemy wartość, żeby ponowne wybranie tego samego pliku
            // wywołało zdarzenie change.
            event.target.value = "";
          }}
        />

        <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
          Wczytanie nowszego pliku podmienia grafik na urządzeniu. Zajęcia, które
          koordynator zmienił, mają na karcie plakietkę „Zmieniono”.
        </p>
      </section>

      {/* POZIOM 3 · Prywatność — miękki baner, bez krwawego tła */}
      <section className="rounded-2xl bg-amber-50 p-4 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.18)]">
        <header className="mb-2 flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-[13px] font-extrabold tracking-tight text-amber-900">
            Prywatność i dane
          </h2>
        </header>
        <p className="text-[11px] leading-relaxed text-amber-900/75">
          Grafik zawiera imiona dzieci uczestniczących w zajęciach — to dane
          wrażliwe. Aplikacja działa w pełni offline, ale zapisuje je na tym
          urządzeniu. Po zakończeniu pracy możesz je trwale usunąć.
        </p>
        <button
          type="button"
          onClick={onEraseData}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-200 bg-white/70 px-4 py-2.5 text-xs font-bold text-amber-800 transition-all active:scale-[0.985]"
        >
          <Trash2 className="h-4 w-4" />
          Usuń grafik z tego urządzenia
        </button>
      </section>

      <p className="flex items-center justify-center gap-1.5 pt-1 text-[10px] font-medium text-zinc-400">
        <WifiOff className="h-3 w-3" />
        Grafik MSPDION działa offline
      </p>
    </div>
  );
};

/** iOS-style przełącznik — jeden komponent dla obu opcji w Ustawieniach. */
const Toggle: React.FC<{
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative mt-0.5 inline-flex h-[1.375rem] w-[2.5rem] shrink-0 rounded-full transition-colors duration-200 ${
      checked ? "bg-emerald-600" : "bg-zinc-200"
    }`}
  >
    <span
      className={`absolute left-0.5 top-0.5 h-[1.125rem] w-[1.125rem] rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? "translate-x-[1.125rem]" : "translate-x-0"
      }`}
    />
  </button>
);

const InfoRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-start justify-between gap-3">
    <dt className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
      {label}
    </dt>
    <dd className="min-w-0 truncate text-right font-semibold text-zinc-800">{value}</dd>
  </div>
);
