import React, { useRef, useState } from "react";
import { FileUp, FolderOpen, Info, Loader2, WifiOff } from "lucide-react";
import { MobileSnapshot } from "../../utils/mobileStore";
import {
  getFileInputAccept,
  isNativeMobile,
  isScheduleFileName,
} from "../../utils/nativeBridge";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "./mobileStyles";

interface MobileImportScreenProps {
  /** Aktualny zrzut — przy reinstalacji pokazujemy, co jest już na urządzeniu. */
  current: MobileSnapshot | null;
  isBusy: boolean;
  error: string | null;
  onImportFile: (file: File) => void;
  onImportText: (content: string, sourceName?: string) => void;
  onOpenNativePicker: () => void;
}

export const MobileImportScreen: React.FC<MobileImportScreenProps> = ({
  current,
  isBusy,
  error,
  onImportFile,
  onImportText,
  onOpenNativePicker,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [wrongFileName, setWrongFileName] = useState<string | null>(null);

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-50 px-4 py-8">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-900 shadow-lg">
            <FileUp className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-3 text-xl font-black text-zinc-900">ShiftFlow</h1>
          <p className="mt-1 text-xs font-semibold text-zinc-500">
            Twój grafik pracy, zawsze pod ręką — także bez internetu.
          </p>
        </div>

        {current && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-900">
            <p className="font-bold">
              Grafik wczytany: {current.entries.length} pozycji
            </p>
            {current.lastModifiedBy && (
              <p className="mt-0.5">
                Ostatnia wersja od {current.lastModifiedBy}
                {current.lastModifiedAt
                  ? ` · ${new Date(current.lastModifiedAt).toLocaleString("pl-PL")}`
                  : ""}
              </p>
            )}
          </div>
        )}

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (file) onImportFile(file);
          }}
          className={`rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
            isDragging ? "border-zinc-900 bg-zinc-100" : "border-zinc-300 bg-white"
          }`}
        >
          {isBusy ? (
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-zinc-400" />
          ) : (
            <FileUp className="mx-auto h-8 w-8 text-zinc-300" />
          )}
          <p className="mt-2 text-sm font-bold text-zinc-800">
            {isBusy ? "Wczytywanie grafiku…" : "Wgraj plik grafiku"}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Plik <span className="font-semibold">.shiftflow</span> lub <span className="font-semibold">.mspdion</span> przekazany przez
            firmę
          </p>

          <div className="mt-4 space-y-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className={BUTTON_PRIMARY}
            >
              <FolderOpen className="h-4 w-4" />
              Wybierz plik
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onOpenNativePicker}
              className={BUTTON_SECONDARY}
            >
              Otwórz z pamięci telefonu
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            // Na telefonach `accept` z nieznanym rozszerzeniem `.mspdion` sprawia,
            // że system ukrywa plik na liście — przyjmujemy więc wszystko,
            // a nazwę sprawdzamy po wyborze (walidacja w MobileApp).
            accept={getFileInputAccept(isNativeMobile())}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file && !isScheduleFileName(file.name)) {
                setWrongFileName(file.name);
                event.target.value = "";
                return;
              }
              setWrongFileName(null);
              if (file) onImportFile(file);
              // Resetujemy wartość, żeby ponowne wybranie tego samego pliku
              // wywołało zdarzenie change.
              event.target.value = "";
            }}
          />
        </div>

        {wrongFileName && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] font-semibold text-rose-900">
            Plik „{wrongFileName}” nie jest plikiem grafiku ShiftFlow. Wybierz plik
            zakończony na <strong>.shiftflow</strong>, <strong>.grafik</strong>, <strong>.mspdion</strong> lub <strong>.json</strong>.
          </p>
        )}

        {error && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] font-semibold text-rose-900">
            {error}
          </p>
        )}

        <details className="mt-4 rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
          <summary className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-zinc-700">
            <Info className="h-3.5 w-3.5" />
            Wklej zawartość pliku
          </summary>
          <PasteBox onImportText={onImportText} disabled={isBusy} />
        </details>

        <p className="mt-4 flex items-start gap-2 text-[10px] leading-relaxed text-zinc-400">
          <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Grafik zapisujemy wyłącznie na tym urządzeniu. Dane nie trafiają na
          żaden serwer. Aby zobaczyć nową wersję, poproś koordynatora o aktualny
          plik .shiftflow / .mspdion.
        </p>
      </div>
    </div>
  );
};

const PasteBox: React.FC<{
  onImportText: (content: string, sourceName?: string) => void;
  disabled: boolean;
}> = ({ onImportText, disabled }) => {
  const [value, setValue] = useState("");

  return (
    <div className="mt-2 space-y-2">
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        rows={4}
        placeholder='{"format":"SHIFTFLOW_SCHEDULE", ...}'
        className="w-full rounded-lg border border-zinc-300 px-2 py-1.5 font-mono text-[10px] text-zinc-800 focus:outline-hidden focus:ring-2 focus:ring-zinc-900"
      />
      <button
        type="button"
        disabled={disabled || value.trim().length === 0}
        onClick={() => onImportText(value.trim())}
        className={BUTTON_PRIMARY}
      >
        Wczytaj grafik
      </button>
    </div>
  );
};
