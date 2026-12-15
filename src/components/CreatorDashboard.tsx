import React, { useState } from "react";
import {
  DollarSign,
  Building2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  PieChart,
  Layers,
  Sparkles,
  Info,
} from "lucide-react";
import { ScheduleConfig, ScheduleEntry } from "../types";
import { calculateSummaryHours } from "../utils/scheduleUtils";

interface CreatorDashboardProps {
  entries: ScheduleEntry[];
  config?: ScheduleConfig;
}

const CARD_PALETTES = [
  { bg: "border-blue-200 bg-blue-50/50", text: "text-blue-700" },
  { bg: "border-emerald-200 bg-emerald-50/50", text: "text-emerald-700" },
  { bg: "border-purple-200 bg-purple-50/50", text: "text-purple-700" },
  { bg: "border-amber-200 bg-amber-50/50", text: "text-amber-700" },
  { bg: "border-rose-200 bg-rose-50/50", text: "text-rose-700" },
  { bg: "border-cyan-200 bg-cyan-50/50", text: "text-cyan-700" },
];

const DEPT_PALETTES = [
  { bg: "border-indigo-200 bg-indigo-50/50", text: "text-indigo-700" },
  { bg: "border-teal-200 bg-teal-50/50", text: "text-teal-700" },
  { bg: "border-cyan-200 bg-cyan-50/50", text: "text-cyan-700" },
  { bg: "border-zinc-200 bg-zinc-50/50", text: "text-zinc-700" },
];

export const CreatorDashboard: React.FC<CreatorDashboardProps> = ({
  entries,
  config,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const summary = calculateSummaryHours(entries, config?.industryPreset || "general");

  // Sprawdzenie czy są jakiekolwiek przypisane dane
  const totalAssignedFundingMinutes = summary.fundingList.reduce(
    (sum, item) => sum + item.minutes,
    0,
  );
  const totalAssignedInstMinutes = summary.institutionList.reduce(
    (sum, item) => sum + item.minutes,
    0,
  );

  return (
    <div
      id="creator-dashboard"
      className="mb-4 bg-white border border-blue-200/80 rounded-xl shadow-xs overflow-hidden print:hidden transition-all"
    >
      {/* Pasek nagłówkowy panelu tworzącego grafik */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-200">
            <DollarSign className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-bold tracking-tight text-white flex items-center gap-1.5">
                Panel osoby tworzącej grafik
              </h2>
              <span className="text-[10px] bg-blue-400/20 text-blue-200 border border-blue-400/30 px-2 py-0.5 rounded-full font-medium">
                Tylko dla Ciebie • Zliczanie na żywo
              </span>
            </div>
            <p className="text-[11px] text-blue-200/80 hidden sm:block">
              Bieżące statystyki budżetów / projektów oraz działów / jednostek w grafiku
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            id="btn-toggle-creator-dashboard"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors border border-white/10"
            title={
              isExpanded
                ? "Zwiń panel podsumowania"
                : "Rozwiń panel podsumowania"
            }
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Zwiń panel</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Pokaż statystyki ({summary.totalOverall}h)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Rozwinięta zawartość panelu */}
      {isExpanded && (
        <div className="p-4 bg-blue-50/20 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 1. SEKCJA: ŹRÓDŁA FINANSOWANIA */}
            <div className="bg-white border border-blue-100 rounded-xl p-3.5 shadow-2xs">
              <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-zinc-100">
                <div className="flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                    Budżet / Źródła finansowania
                  </h3>
                </div>
                <span className="text-xs font-semibold text-zinc-500">
                  Przypisano:{" "}
                  <strong className="text-blue-900">
                    {(totalAssignedFundingMinutes / 60).toFixed(1)}h
                  </strong>
                </span>
              </div>

              {/* Siatka opcji finansowania */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {summary.fundingList.map((item, idx) => {
                  const hasHours = item.minutes > 0;
                  const palette = CARD_PALETTES[idx % CARD_PALETTES.length];
                  const badgeBg = palette.bg;
                  const textBadge = palette.text;

                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-lg border transition-all ${badgeBg} ${
                        hasHours
                          ? "ring-1 ring-black/5 shadow-2xs"
                          : "opacity-70"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold ${textBadge}`}>
                          {item.label}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-medium">
                          {item.count} {item.count === 1 ? "wpis" : "wpisy"}
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-base font-extrabold text-zinc-900 tracking-tight">
                          {item.hours}h
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {item.minutes > 0 ? `${item.minutes} min` : "0 min"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {summary.unassignedFunding.minutes > 0 && (
                <div className="mt-2.5 pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-zinc-400" />
                    Wpisy bez wybranego finansowania:
                  </span>
                  <strong className="text-zinc-700">
                    {summary.unassignedFunding.hours}h (
                    {summary.unassignedFunding.count} wpisów)
                  </strong>
                </div>
              )}
            </div>

            {/* 2. SEKCJA: INSTYTUCJE */}
            <div className="bg-white border border-indigo-100 rounded-xl p-3.5 shadow-2xs">
              <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-zinc-100">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                    Działy / Jednostki
                  </h3>
                </div>
                <span className="text-xs font-semibold text-zinc-500">
                  Przypisano:{" "}
                  <strong className="text-indigo-900">
                    {(totalAssignedInstMinutes / 60).toFixed(1)}h
                  </strong>
                </span>
              </div>

              {/* Siatka opcji instytucji */}
              <div className="grid grid-cols-2 gap-2">
                {summary.institutionList.map((item, idx) => {
                  const hasHours = item.minutes > 0;
                  const palette = DEPT_PALETTES[idx % DEPT_PALETTES.length];
                  const badgeBg = palette.bg;
                  const textBadge = palette.text;

                  return (
                    <div
                      key={item.id}
                      className={`p-2.5 rounded-lg border transition-all ${badgeBg} ${
                        hasHours
                          ? "ring-1 ring-black/5 shadow-2xs"
                          : "opacity-70"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold ${textBadge}`}>
                          {item.label}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-medium">
                          {item.count} {item.count === 1 ? "wpis" : "wpisy"}
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-base font-extrabold text-zinc-900 tracking-tight">
                          {item.hours}h
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {item.minutes > 0 ? `${item.minutes} min` : "0 min"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {summary.unassignedInstitution.minutes > 0 && (
                <div className="mt-2.5 pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
                  <span className="flex items-center gap-1">
                    <Info className="w-3.5 h-3.5 text-zinc-400" />
                    Wpisy bez wybranego działu / jednostki:
                  </span>
                  <strong className="text-zinc-700">
                    {summary.unassignedInstitution.hours}h (
                    {summary.unassignedInstitution.count} wpisów)
                  </strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
