import React, { useState } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { ScheduleConfig, ScheduleEntry } from '../types';
import { parseScheduleFile } from '../utils/scheduleFormat';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (config: ScheduleConfig | undefined, entries: ScheduleEntry[], mode: 'replace' | 'merge') => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onImport }) => {
  const [fileContent, setFileContent] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsedData, setParsedData] = useState<{
    config?: ScheduleConfig;
    entries?: ScheduleEntry[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setFileContent(text);
      const res = parseScheduleFile(text);
      if (res.success && res.entries) {
        setParsedData({
          config: res.config,
          entries: res.entries,
        });
      } else {
        setParsedData(null);
        setError(res.error || 'Nie udało się wczytać grafiku z tego pliku.');
      }
    };
    reader.onerror = () => {
      setError('Błąd podczas odczytu pliku z dysku.');
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setFileContent(text);
      const res = parseScheduleFile(text);
      if (res.success && res.entries) {
        setParsedData({
          config: res.config,
          entries: res.entries,
        });
      } else {
        setParsedData(null);
        setError(res.error || 'Nie udało się wczytać grafiku z tego pliku.');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!parsedData || !parsedData.entries) return;
    onImport(parsedData.config, parsedData.entries, importMode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-zinc-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-zinc-50">
          <div className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-zinc-700" />
            <h2 className="text-base font-bold text-zinc-900">Importuj grafik (.shiftflow / .json)</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-zinc-200 rounded-lg text-zinc-500 hover:text-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className="border-2 border-dashed border-zinc-300 hover:border-zinc-500 rounded-xl p-6 text-center cursor-pointer bg-zinc-50/50 hover:bg-zinc-50 transition-colors"
            onClick={() => document.getElementById('shiftflow-file-input')?.click()}
          >
            <Upload className="w-8 h-8 mx-auto text-zinc-400 mb-2" />
            <p className="text-sm font-semibold text-zinc-800">
              {fileName ? fileName : 'Kliknij tutaj lub przeciągnij plik grafiku'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              Obsługuje format *.shiftflow, *.grafik, *.mspdion oraz *.json
            </p>
            <input
              id="shiftflow-file-input"
              type="file"
              accept=".shiftflow,.grafik,.mspdion,.json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          {parsedData && (
            <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>Pomyślnie rozpoznano plik grafiku ShiftFlow</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-zinc-500">Pracownik:</span>{' '}
                  <span className="font-bold text-zinc-800">
                    {parsedData.config?.employeeName || 'Brak danych'}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Liczba wpisów:</span>{' '}
                  <span className="font-bold text-zinc-800">
                    {parsedData.entries?.length || 0}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Ważny od:</span>{' '}
                  <span className="font-bold text-zinc-800">
                    {parsedData.config?.validFrom || 'Domyślna'}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Wymiar etatu:</span>{' '}
                  <span className="font-bold text-zinc-800">
                    {parsedData.config?.employmentType || 'pełny'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-200 space-y-1.5">
                <span className="text-xs font-semibold text-zinc-700 block">Sposób importu:</span>
                <label className="flex items-center gap-2 text-xs text-zinc-800 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="accent-zinc-900"
                  />
                  <span>Zastąp bieżący grafik (zalecane)</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-zinc-800 cursor-pointer">
                  <input
                    type="radio"
                    name="importMode"
                    value="merge"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="accent-zinc-900"
                  />
                  <span>Dołącz wpisy do istniejącego grafiku</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-zinc-200 bg-zinc-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-zinc-300 hover:bg-zinc-200 rounded-lg text-xs font-semibold text-zinc-700 transition-colors"
          >
            Anuluj
          </button>
          <button
            type="button"
            disabled={!parsedData}
            onClick={handleConfirmImport}
            className="px-5 py-2 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-300 text-white rounded-lg text-xs font-bold transition-colors"
          >
            Wczytaj grafik
          </button>
        </div>
      </div>
    </div>
  );
};
