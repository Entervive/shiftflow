import React, { useState, useEffect } from "react";
import {
  X,
  Settings,
  Clock,
  Calendar,
  Check,
  RotateCcw,
  AlertCircle,
} from "lucide-react";
import { DAYS_OF_WEEK, INDUSTRY_PRESETS, IndustryPresetId, ScheduleConfig, ScheduleEntry } from "../types";
import {
  buildAxisConflictMessage,
  dateToIso,
  getAxisConflicts,
  getTodayFormatted,
  isoToDateFormatted,
  validateTimeRange,
} from "../utils/scheduleUtils";

interface ConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  onSave: (newConfig: ScheduleConfig) => void;
}

const HOURS_LIST = [
  "06:00",
  "06:30",
  "07:00",
  "07:30",
  "08:00",
  "08:30",
  "09:00",
  "10:00",
  "16:00",
  "17:00",
  "18:00",
  "18:45",
  "19:00",
  "20:00",
  "21:00",
];

export const ConfigModal: React.FC<ConfigModalProps> = ({
  isOpen,
  onClose,
  config,
  entries,
  onSave,
}) => {
  const [title, setTitle] = useState(config.title);
  const [companyName, setCompanyName] = useState(config.companyName || "Moja Firma");
  const [industryPreset, setIndustryPreset] = useState<IndustryPresetId>(config.industryPreset || "general");
  const [employeeName, setEmployeeName] = useState(config.employeeName);
  const [validFrom, setValidFrom] = useState(config.validFrom);
  const [validTo, setValidTo] = useState(config.validTo || "");
  const [employmentType, setEmploymentType] = useState(config.employmentType);
  const [startHour, setStartHour] = useState(config.startHour);
  const [endHour, setEndHour] = useState(config.endHour);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(config.title);
    setCompanyName(config.companyName || "Moja Firma");
    setIndustryPreset(config.industryPreset || "general");
    setEmployeeName(config.employeeName);
    setValidFrom(config.validFrom);
    setValidTo(config.validTo || "");
    setEmploymentType(config.employmentType);
    setStartHour(config.startHour);
    setEndHour(config.endHour);
    setError(null);
  }, [config, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rangeCheck = validateTimeRange(startHour, endHour);
    if (!rangeCheck.valid) {
      setError(rangeCheck.error || "Nieprawidłowy zakres godzin osi grafiku");
      return;
    }

    const conflicts = getAxisConflicts(startHour, endHour, entries);

    if (conflicts.length > 0) {
      setError(buildAxisConflictMessage(startHour, endHour, conflicts));
      return;
    }

    // Data końca obowiązywania musi być po dacie początkowej — inaczej seria
    // w kalendarzu pracownika byłaby odwrócona.
    const fromIso = dateToIso(validFrom.trim());
    const toIso = dateToIso(validTo.trim());
    if (toIso && fromIso && toIso < fromIso) {
      setError("Data zakończenia grafiku nie może być wcześniejsza niż data rozpoczęcia.");
      return;
    }

    onSave({
      ...config,
      title: title.trim() || "GRAFIK PRACY",
      companyName: companyName.trim() || "Moja Firma",
      industryPreset,
      employeeName: employeeName.trim(),
      validFrom: validFrom.trim(),
      validTo: validTo.trim() || undefined,
      employmentType: employmentType.trim() || "pełny",
      startHour,
      endHour,
    });
    onClose();
  };

  return (
    <div
      id="modal-config"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-zinc-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-zinc-50">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-zinc-700" />
            <h2 className="text-lg font-bold text-zinc-900">
              Ustawienia i struktura grafiku
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Nazwa firmy / organizacji
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="np. Acme Sp. z o.o."
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Szablon branżowy (słowniki)
              </label>
              <select
                value={industryPreset}
                onChange={(e) => setIndustryPreset(e.target.value as IndustryPresetId)}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              >
                {Object.values(INDUSTRY_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
              Tytuł grafiku (nagłówek na samej górze)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="np. GRAFIK PRACY — DZIAŁ OBSŁUGI"
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Imię i nazwisko
              </label>
              <input
                type="text"
                value={employeeName}
                onChange={(e) => setEmployeeName(e.target.value)}
                placeholder="np. Jan Kowalski"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
                Wymiar etatu
              </label>
              <input
                type="text"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                placeholder="np. pełny, 1/2"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600">
                Ważny od:
              </label>
              <button
                type="button"
                onClick={() => setValidFrom(getTodayFormatted())}
                className="text-[11px] text-zinc-600 hover:text-zinc-900 font-semibold underline flex items-center gap-1"
              >
                Ustaw dzisiaj ({getTodayFormatted()})
              </button>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  placeholder={`np. ${getTodayFormatted()}`}
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                />
              </div>
              <div className="flex items-center">
                <input
                  id="calendar-date-picker"
                  type="date"
                  value={dateToIso(validFrom) || ""}
                  onChange={(e) => {
                    if (e.target.value) {
                      setValidFrom(isoToDateFormatted(e.target.value));
                    }
                  }}
                  className="px-2.5 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800 cursor-pointer"
                  title="Wybierz datę z kalendarza"
                />
              </div>
            </div>

            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mt-3 mb-1">
              Grafik obowiązuje do (opcjonalnie):
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  id="calendar-date-picker-end"
                  type="text"
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  placeholder="np. 30.06.2027 (puste = bez daty końcowej)"
                  className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                />
              </div>
              <div className="flex items-center">
                <input
                  type="date"
                  value={dateToIso(validTo) || ""}
                  onChange={(e) => {
                    if (e.target.value) {
                      setValidTo(isoToDateFormatted(e.target.value));
                    }
                  }}
                  className="px-2.5 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800 cursor-pointer"
                  title="Wybierz datę zakończenia z kalendarza"
                />
              </div>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Wyznacza zakres powtarzania wpisów tygodniowych po wyeksportowaniu
              grafiku do kalendarza (.ics) dla pracownika.
            </p>
          </div>

          <div className="pt-2 border-t border-zinc-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1">
              Widoczna oś godzinowa tabeli (od - do):
            </label>            <p className="text-[11px] text-zinc-500 mb-3">
              Określa zakres godzin wyświetlanych w pionowej osi tabeli. Godziny
              pracy pracownika (etat np. 8:00 - 14:00, zlecenie np. 14:00 -
              16:00) wyliczają się automatycznie z wpisów w nagłówkach
              poszczególnych dni.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-600 font-medium mb-1">
                  Od godziny (początek osi):
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    placeholder="07:00"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-600 font-medium mb-1">
                  Do godziny (koniec osi):
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                    placeholder="19:00"
                    className="w-full pl-9 pr-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="text-[11px] text-zinc-400 font-medium">
                Szybki wybór osi:
              </span>
              {["07:00 - 19:00", "08:00 - 16:00", "07:00 - 17:00"].map(
                (preset) => {
                  const [s, e] = preset.split(" - ");
                  return (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => {
                        setStartHour(s);
                        setEndHour(e);
                      }}
                      className="text-[11px] px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-md font-medium transition-colors"
                    >
                      {preset}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-zinc-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-zinc-300 hover:bg-zinc-100 rounded-lg text-xs font-semibold text-zinc-700 transition-colors"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-bold transition-colors"
            >
              <Check className="w-4 h-4" />
              Zastosuj zmiany
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
