import React, { useState, useEffect } from "react";
import {
  X,
  Clock,
  AlertCircle,
  Plus,
  Check,
  DollarSign,
  Building2,
} from "lucide-react";
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  OrderType,
  ScheduleConfig,
  ScheduleEntry,
  FundingType,
  InstitutionType,
  INDUSTRY_PRESETS,
} from "../types";
import {
  buildAxisConflictMessage,
  generateTimeSlots,
  getAxisConflicts,
  hasOverlap,
  minutesToTime,
  normalizeFundingType,
  normalizeFundingValues,
  timeToMinutes,
  validateTimeRange,
} from "../utils/scheduleUtils";
import {
  dayOfWeekFromDate,
  fromIsoDate,
  isValidIsoDate,
  isoToPolishDate,
  todayIso,
} from "../utils/mobileDates";

interface AddEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    entry: Omit<ScheduleEntry, "id" | "createdAt">,
    editId?: string,
  ) => void;
  onDelete?: (id: string) => void;
  config: ScheduleConfig;
  entries: ScheduleEntry[];
  initialData?: Partial<ScheduleEntry> | null;
  editId?: string;
}

export const AddEntryModal: React.FC<AddEntryModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  config,
  entries,
  initialData,
  editId,
}) => {
  const preset = INDUSTRY_PRESETS[config.industryPreset || "general"] || INDUSTRY_PRESETS.general;
  const classTypeOptions = preset.classTypes;
  const taskTypeOptions = preset.taskTypes;
  const orderNameOptions = preset.orderNames;
  const fundingOptions = preset.fundingOptions;
  const institutionOptions = preset.institutions;

  const [day, setDay] = useState<DayOfWeek>("poniedziałek");
  const [startTime, setStartTime] = useState<string>("08:00");
  const [endTime, setEndTime] = useState<string>("09:00");
  const [subject, setSubject] = useState<string>(""); // zadanie / zmiana / klient
  const [room, setRoom] = useState<string>(classTypeOptions[0] || "Biuro");
  const [location, setLocation] = useState<string>(preset.locations[0] || "");
  const [therapy, setTherapy] = useState<string>(taskTypeOptions[0] || "Zmiana podstawowa");
  const [orderType, setOrderType] = useState<OrderType>("etat");
  const [orderName, setOrderName] = useState<string>("etat");
  const [funding, setFunding] = useState<FundingType[]>([]);
  const [customFunding, setCustomFunding] = useState<string>("");
  const [institution, setInstitution] = useState<InstitutionType | undefined>(
    undefined,
  );
  const [customInstitution, setCustomInstitution] = useState<string>("");
  // Wpis powtarzalny (brak daty) albo jednorazowy przypisany do konkretnego dnia.
  const [isOneOff, setIsOneOff] = useState(false);
  const [oneOffDate, setOneOffDate] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const availableSlots = generateTimeSlots(
    config.startHour,
    config.endHour,
    config.intervalMinutes,
  );
  const endSlots = [...availableSlots.slice(1), config.endHour];

  useEffect(() => {
    if (initialData) {
      if (initialData.day) setDay(initialData.day);
      if (initialData.startTime) setStartTime(initialData.startTime);
      if (initialData.endTime) {
        setEndTime(initialData.endTime);
      } else if (initialData.startTime) {
        const startMin = timeToMinutes(initialData.startTime);
        const autoEnd = minutesToTime(startMin + 60);
        setEndTime(
          timeToMinutes(autoEnd) <= timeToMinutes(config.endHour)
            ? autoEnd
            : config.endHour,
        );
      }
      setSubject(initialData.subject || "");
      setRoom(initialData.room || classTypeOptions[0] || "");
      setLocation(initialData.location || "");
      setTherapy(initialData.therapy || taskTypeOptions[0] || "");
      setOrderType(initialData.orderType || "etat");
      setOrderName(
        initialData.orderName ||
          (initialData.orderType === "etat" ? "etat" : ""),
      );
      setFunding(
        normalizeFundingValues(
          initialData.funding as
            | FundingType[]
            | FundingType
            | string
            | string[]
            | undefined,
        ),
      );
      setCustomFunding(initialData.customFunding || "");
      setInstitution(initialData.institution);
      setCustomInstitution(initialData.customInstitution || "");
      const initialDate = initialData.date || "";
      setIsOneOff(Boolean(initialDate));
      setOneOffDate(initialDate);
    } else {
      setDay("poniedziałek");
      setStartTime(config.startHour || "08:00");
      const startMin = timeToMinutes(config.startHour || "08:00");
      const autoEnd = minutesToTime(startMin + 60);
      setEndTime(
        timeToMinutes(autoEnd) <= timeToMinutes(config.endHour)
          ? autoEnd
          : config.endHour,
      );
      setSubject("");
      setRoom(classTypeOptions[0] || "");
      setLocation("");
      setTherapy(taskTypeOptions[0] || "");
      setOrderType("etat");
      setOrderName("etat");
      setFunding([]);
      setCustomFunding("");
      setInstitution(undefined);
      setCustomInstitution("");
      setIsOneOff(false);
      setOneOffDate("");
    }
    setError(null);
  }, [initialData, isOpen, config.startHour, config.endHour, config.industryPreset]);

  const handleFillSample = () => {
    setSubject("Obsługa projektu / zmiana");
    setRoom(classTypeOptions[0] || "Biuro");
    setLocation(preset.locations[0] || "Siedziba główna");
    setTherapy(taskTypeOptions[0] || "Zmiana podstawowa");
    setOrderType("zlecenie");
    setOrderName(`zlec. ${orderNameOptions[0] || "Projekt A"}`);
    const firstFunding = fundingOptions.find((f) => f.id !== "inne")?.id;
    setFunding(firstFunding ? [firstFunding] : []);
    const firstInst = institutionOptions.find((i) => i.id !== "inne")?.id;
    setInstitution(firstInst);
    setError(null);
  };

  if (!isOpen) return null;

  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    const startMin = timeToMinutes(newStart);
    const currentEndMin = timeToMinutes(endTime);
    if (currentEndMin <= startMin) {
      const nextSlot =
        availableSlots.find((s) => timeToMinutes(s) === startMin + 60) ||
        endSlots.find((s) => timeToMinutes(s) > startMin) ||
        config.endHour;
      setEndTime(nextSlot);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const rangeCheck = validateTimeRange(startTime, endTime);
    if (!rangeCheck.valid) {
      setError(rangeCheck.error || "Nieprawidłowy zakres godzin");
      return;
    }

    if (!subject.trim()) {
      setError('Pole "Czego dotyczy" jest wymagane (np. zmiana, zadanie, projekt lub klient)');
      return;
    }

    if (isOneOff && !isValidIsoDate(oneOffDate)) {
      setError("Wybierz poprawną datę zajęć jednorazowych.");
      return;
    }

    // Data wpisu musi zgadzać się z wybranym dniem tygodnia, inaczej grafik
    // i aplikacja mobilna pokazałyby zajęcia w dwóch różnych dniach.
    if (isOneOff) {
      const dateWeekday = dayOfWeekFromDate(fromIsoDate(oneOffDate) || new Date());
      if (dateWeekday !== day) {
        setError(
          `Wybrana data ${isoToPolishDate(oneOffDate)} to ${dateWeekday}, a zaznaczono ${day}. Popraw dzień tygodnia albo datę.`,
        );
        return;
      }
    }

    let finalOrderName = "etat";
    if (orderType === "zlecenie") {
      finalOrderName = orderName.trim() || "zlecenie";
    } else if (orderType === "inne") {
      finalOrderName = orderName.trim() || "inne";
    }

    const entryStart = timeToMinutes(startTime);
    const entryEnd = timeToMinutes(endTime);
    const normalizedFunding = funding.length > 0 ? funding : undefined;
    const axisConflicts = getAxisConflicts(config.startHour, config.endHour, [
      {
        id: editId || "draft-entry",
        day,
        startTime,
        endTime,
        subject: subject.trim() || "Wpis",
        room: room.trim(),
        location: location.trim(),
        therapy: therapy.trim(),
        orderType,
        orderName: finalOrderName,
        funding,
        customFunding: funding.includes("inne") ? customFunding.trim() : undefined,
        institution,
        customInstitution:
          institution === "inne" ? customInstitution.trim() : undefined,
        createdAt: Date.now(),
      },
      ...entries.filter((entry) => entry.id !== editId),
    ]);

    if (axisConflicts.length > 0) {
      const conflictEntry = axisConflicts.find(
        (entry) => entry.id === (editId || "draft-entry"),
      );
      setError(
        conflictEntry
          ? `Wpis ${startTime}-${endTime} wychodzi poza widoczną oś grafiku (${config.startHour}-${config.endHour}). Zmień godziny wpisu albo poszerz zakres w ustawieniach.`
          : buildAxisConflictMessage(
              config.startHour,
              config.endHour,
              axisConflicts,
            ),
      );
      return;
    }

    const overlap = hasOverlap({ day, startTime, endTime }, entries, editId);
    if (overlap) {
      setError(
        `Uwaga: W tym terminie istnieje już wpis: "${overlap.subject}" (${overlap.startTime}-${overlap.endTime}). Zmień godziny lub dzień.`,
      );
      return;
    }

    onSave(
      {
        day,
        startTime,
        endTime,
        subject: subject.trim(),
        room: room.trim(),
        location: location.trim(),
        therapy: therapy.trim(),
        orderType,
        orderName: finalOrderName,
        funding,
        customFunding: funding.includes("inne") ? customFunding.trim() : undefined,
        institution,
        customInstitution:
          institution === "inne" ? customInstitution.trim() : undefined,
        date: isOneOff ? oneOffDate : undefined,
      },
      editId,
    );
    onClose();
  };

  const durationMin = Math.max(
    0,
    timeToMinutes(endTime) - timeToMinutes(startTime),
  );
  const slotCount = Math.floor(durationMin / 15);

  return (
    <div
      id="modal-add-entry"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
    >
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-zinc-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-zinc-50">
          <div>
            <h2 className="text-lg font-bold text-zinc-900">
              {editId ? "Edytuj wpis w grafiku" : "Dodaj wpis do grafiku"}
            </h2>
            <p className="text-xs text-zinc-500">
              Uzupełnij dane wpisu – komórki zostaną automatycznie scalone w
              siatce grafiku
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editId && (
              <button
                type="button"
                onClick={handleFillSample}
                className="px-2.5 py-1 text-xs font-semibold text-zinc-700 bg-white hover:bg-zinc-100 border border-zinc-300 rounded-lg shadow-2xs transition-colors"
                title="Wstaw przykładowe dane: imię i nazwisko dziecka, przedszkole, t. pedagogiczna, zlec. Lepsze Jutro"
              >
                Przykładowy wpis
              </button>
            )}
            <button
              id="btn-modal-close"
              onClick={onClose}
              className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Dzień tygodnia */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2">
              1. Wybierz dzień tygodnia (od poniedziałku do piątku)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {DAYS_OF_WEEK.map((d) => {
                const isSelected = day === d.id;
                return (
                  <button
                    type="button"
                    key={d.id}
                    id={`btn-day-${d.id}`}
                    onClick={() => setDay(d.id)}
                    className={`py-2 px-1 text-center rounded-lg border text-xs font-semibold transition-all ${
                      isSelected
                        ? "bg-zinc-900 text-white border-zinc-900 shadow-sm"
                        : "bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200"
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>

            {/* Wybór: wpis powtarzalny co tydzień albo jednorazowy w konkretnym dniu.
                Tryb jednorazowy jest potrzebny pracownikowi do zobaczenia
                prawdziwej daty w aplikacji mobilnej i w kalendarzu. */}
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                id="btn-repeat-pattern"
                onClick={() => {
                  setIsOneOff(false);
                  setOneOffDate("");
                }}
                aria-pressed={!isOneOff}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                  !isOneOff
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Powtarzalny co tydzień
              </button>
              <button
                type="button"
                id="btn-one-off"
                onClick={() => {
                  setIsOneOff(true);
                  if (!oneOffDate) setOneOffDate(todayIso());
                }}
                aria-pressed={isOneOff}
                className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                  isOneOff
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Jednorazowy (konkretna data)
              </button>
            </div>

            {isOneOff && (
              <div className="mt-2">
                <label className="block text-xs text-zinc-500 mb-1">
                  Data zajęć:
                </label>
                <input
                  id="input-entry-date"
                  type="date"
                  value={oneOffDate}
                  min="2020-01-01"
                  max="2100-12-31"
                  onChange={(e) => setOneOffDate(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Tak wpis trafi do aplikacji mobilnej i kalendarza jako pojedyncze
                  wydarzenie, a nie seria tygodniowa.
                </p>
              </div>
            )}
          </div>

          {/* 2. Godziny (odstępy co 15 minut) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-2">
              2. Godzina wpisu (odstępy co 15 minut)
            </label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-500 mb-1">
                  Godzina od:
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                  <select
                    id="input-start-time"
                    value={startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 appearance-none bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                  >
                    {availableSlots.map((time) => (
                      <option key={`start-${time}`} value={time}>
                        {time}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-500 mb-1">
                  Godzina do:
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                  <select
                    id="input-end-time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 appearance-none bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
                  >
                    {endSlots
                      .filter(
                        (time) =>
                          timeToMinutes(time) > timeToMinutes(startTime),
                      )
                      .map((time) => (
                        <option key={`end-${time}`} value={time}>
                          {time}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>
            <p className="text-xs text-zinc-500 mt-1.5">
              Czas trwania:{" "}
              <span className="font-semibold text-zinc-800">
                {durationMin} minut
              </span>{" "}
              ({slotCount} slotów po 15 min)
            </p>
          </div>

          {/* 3. Czego dotyczy */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600">
                3. Czego dotyczy (zmiana, projekt, klient)
              </label>
              <span className="text-xs text-zinc-400">
                Główna scalona komórka
              </span>
            </div>
            <input
              id="input-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="np. Zmiana poranna, Projekt X lub Jan Kowalski"
              className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-bold text-zinc-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              required
            />
          </div>

          {/* 4. Miejsce / stanowisko i Lokalizacja */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1.5">
                4. Miejsce / typ
              </label>
              <input
                id="input-room"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Wpisz miejsce lub wybierz opcję poniżej"
                className="w-full px-3 py-2 mb-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              />
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1.5">
                {classTypeOptions.map((opt) => {
                  const isSelected = room === opt;
                  return (
                    <button
                      type="button"
                      key={opt}
                      onClick={() => setRoom(opt)}
                      className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                        isSelected
                          ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                          : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setRoom("")}
                  className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    room !== "" && !classTypeOptions.includes(room)
                      ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                      : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                  }`}
                >
                  Inne
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1.5">
                5. Lokalizacja / szczegóły
              </label>
              <input
                id="input-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="np. Sala 4, Siedziba główna, Zdalnie"
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
              />
            </div>
          </div>

          {/* 5. Rodzaj zadania / zmiany */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 mb-1.5">
              6. Rodzaj zadania / zmiany
            </label>
            <input
              id="input-therapy"
              type="text"
              value={therapy}
              onChange={(e) => setTherapy(e.target.value)}
              placeholder="Wpisz rodzaj zadania (lub wybierz poniżej)"
              className="w-full px-3 py-2 mb-2 bg-zinc-50 border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-800"
            />
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1.5">
              {taskTypeOptions.map((opt) => {
                const isSelected = therapy === opt;
                return (
                  <button
                    type="button"
                    key={opt}
                    onClick={() => setTherapy(opt)}
                    className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                        : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setTherapy("")}
                className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  therapy !== "" && !taskTypeOptions.includes(therapy)
                    ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                    : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                }`}
              >
                Inne
              </button>
            </div>
          </div>

          {/* 6. Typ rozliczenia: Etat / Zlecenie / Inne */}
          <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-200 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-700">
              7. Forma rozliczenia
            </label>

            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="orderType"
                  value="zlecenie"
                  checked={orderType === "zlecenie"}
                  onChange={() => {
                    setOrderType("zlecenie");
                    if (
                      orderName === "etat" ||
                      orderName === "inne" ||
                      orderName === ""
                    ) {
                      setOrderName(`zlec. ${orderNameOptions[0] || "Projekt A"}`);
                    }
                  }}
                  className="w-4 h-4 text-zinc-900 accent-zinc-900 cursor-pointer"
                />
                <span className="text-sm font-semibold text-zinc-800">
                  Zlecenie
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="orderType"
                  value="etat"
                  checked={orderType === "etat"}
                  onChange={() => {
                    setOrderType("etat");
                    setOrderName("etat");
                  }}
                  className="w-4 h-4 text-zinc-900 accent-zinc-900 cursor-pointer"
                />
                <span className="text-sm font-semibold text-zinc-800">
                  Etat
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="orderType"
                  value="inne"
                  checked={orderType === "inne"}
                  onChange={() => {
                    setOrderType("inne");
                    if (
                      orderName === "etat" ||
                      orderName.startsWith("zlec.")
                    ) {
                      setOrderName("");
                    }
                  }}
                  className="w-4 h-4 text-zinc-900 accent-zinc-900 cursor-pointer"
                />
                <span className="text-sm font-semibold text-zinc-800">
                  Inne
                </span>
              </label>
            </div>

            {orderType === "zlecenie" && (
              <div className="pt-2 border-t border-zinc-200">
                <label className="block text-xs text-zinc-600 mb-1 font-medium">
                  Nazwa zlecenia:
                </label>
                <input
                  id="input-order-name"
                  type="text"
                  value={orderName}
                  onChange={(e) => {
                    // Przy zleceniu zawsze pilnujemy skrótu "zlec." na początku
                    const raw = e.target.value.replace(/^\s*zlec\.?\s*/i, "");
                    setOrderName("zlec. " + raw);
                  }}
                  placeholder="Wpisz nazwę zlecenia (lub wybierz punkt poniżej)"
                  className="w-full px-3 py-2 mb-2 bg-white border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-800"
                />
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1.5">
                  {orderNameOptions.map((opt) => {
                    const full = `zlec. ${opt}`;
                    const isSelected = orderName === full;
                    return (
                      <button
                        type="button"
                        key={opt}
                        onClick={() => setOrderName(full)}
                        className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                          isSelected
                            ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                            : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setOrderName("zlec. ")}
                    className={`py-2 px-3 text-center rounded-lg border text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                      orderName !== "" &&
                      !orderNameOptions.some(
                        (opt) => orderName === `zlec. ${opt}`,
                      )
                        ? "bg-indigo-600 border-indigo-700 text-white shadow-xs"
                        : "bg-white border-zinc-300 text-zinc-700 hover:bg-indigo-50"
                    }`}
                  >
                    Inne
                  </button>
                </div>
              </div>
            )}

            {orderType === "inne" && (
              <div className="pt-2 border-t border-zinc-200">
                <label className="block text-xs text-zinc-600 mb-1 font-medium">
                  Opis formy rozliczenia (własny wpis):
                </label>
                <input
                  id="input-order-name-inne"
                  type="text"
                  value={orderName}
                  onChange={(e) => setOrderName(e.target.value)}
                  placeholder="Wpisz własną formę (np. inne, wolontariat, porozumienie)"
                  className="w-full px-3 py-2 bg-white border border-zinc-300 rounded-lg text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-800"
                />
              </div>
            )}
          </div>

          {/* 8. Finansowanie (tylko dla osoby tworzącej grafik) */}
          <div className="p-4 bg-blue-50/40 rounded-xl border border-blue-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-blue-700" />
                <label className="block text-xs font-bold uppercase tracking-wider text-blue-900">
                  8. Budżet / źródło finansowania (tylko dla koordynatora)
                </label>
              </div>
              {funding.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFunding([]);
                    setCustomFunding("");
                  }}
                  className="text-[11px] text-blue-700 hover:text-blue-900 underline font-medium"
                >
                  Wyczyść
                </button>
              )}
            </div>
            <p className="text-[11px] text-blue-800/80">
              Opcjonalne oznaczenie budżetu lub projektu do podsumowań godzin.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {fundingOptions.map((opt) => {
                const isSelected = funding.includes(opt.id);
                return (
                  <button
                    type="button"
                    key={opt.id}
                    id={`btn-funding-${opt.id}`}
                    onClick={() =>
                      setFunding((prev) => {
                        const exists = prev.includes(opt.id);
                        return exists
                          ? prev.filter((item) => item !== opt.id)
                          : [...prev, opt.id];
                      })
                    }
                    className={`py-2 px-2 text-center rounded-lg border text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-blue-600 border-blue-700 text-white shadow-xs scale-102"
                        : "bg-white border-blue-200 text-zinc-700 hover:bg-blue-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {funding.includes("inne") && (
              <div className="pt-2 border-t border-blue-200">
                <label className="block text-xs text-blue-950 mb-1 font-semibold">
                  Wpisz własne źródło finansowania:
                </label>
                <input
                  id="input-custom-funding"
                  type="text"
                  value={customFunding}
                  onChange={(e) => setCustomFunding(e.target.value)}
                  placeholder="np. Sponsor, Projekt UE, Urząd Miasta..."
                  className="w-full px-3 py-2 bg-white border border-blue-300 rounded-lg text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>

          {/* 9. Instytucja (opcja dodatkowa) */}
          <div className="p-4 bg-indigo-50/40 rounded-xl border border-indigo-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-700" />
                <label className="block text-xs font-bold uppercase tracking-wider text-indigo-900">
                  9. Dział / jednostka (opcja dodatkowa)
                </label>
              </div>
              {institution && (
                <button
                  type="button"
                  onClick={() => {
                    setInstitution(undefined);
                    setCustomInstitution("");
                  }}
                  className="text-[11px] text-indigo-700 hover:text-indigo-900 underline font-medium"
                >
                  Wyczyść
                </button>
              )}
            </div>
            <p className="text-[11px] text-indigo-800/80">
              Wskaż dział, zespół lub placówkę realizacji.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {institutionOptions.map((opt) => {
                const isSelected = institution === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    id={`btn-inst-${opt.id}`}
                    onClick={() => setInstitution(opt.id)}
                    className={`py-2 px-2 text-center rounded-lg border text-xs font-bold transition-all ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-700 text-white shadow-xs scale-102"
                        : "bg-white border-indigo-200 text-zinc-700 hover:bg-indigo-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {institution === "inne" && (
              <div className="pt-2 border-t border-indigo-200">
                <label className="block text-xs text-indigo-950 mb-1 font-semibold">
                  Wpisz własną instytucję:
                </label>
                <input
                  id="input-custom-institution"
                  type="text"
                  value={customInstitution}
                  onChange={(e) => setCustomInstitution(e.target.value)}
                  placeholder="np. Poradnia, Centrum Rozwoju, Zespół Szkół..."
                  className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-lg text-sm font-semibold text-zinc-800 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            )}
          </div>
        </form>

        {/* Footer actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-zinc-200 bg-zinc-50">
          {editId && onDelete ? (
            <button
              type="button"
              id="btn-modal-delete"
              onClick={() => {
                onDelete(editId);
                onClose();
              }}
              className="px-3 py-2 bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-semibold transition-colors"
            >
              Usuń ten wpis
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              id="btn-modal-cancel"
              onClick={onClose}
              className="px-4 py-2 border border-zinc-300 hover:bg-zinc-100 rounded-lg text-xs font-semibold text-zinc-700 transition-colors"
            >
              Anuluj
            </button>
            <button
              type="button"
              id="btn-modal-submit"
              onClick={handleSubmit}
              className="flex items-center gap-1.5 px-5 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-bold shadow transition-colors"
            >
              {editId ? (
                <Check className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {editId ? "Zapisz zmiany" : "Wstaw wpis do grafiku"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
