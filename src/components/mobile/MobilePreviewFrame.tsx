import React from "react";
import { ArrowLeft, Smartphone } from "lucide-react";

interface MobilePreviewFrameProps {
  onExit: () => void;
  children: React.ReactNode;
}

/**
 * Ramka podglądu mobilnego w aplikacji na komputerze.
 *
 * Pokazuje widok telefonu (aspect 9:19,5) i pozwala wrócić do edytora.
 * Kontroler ramki jest celowo przyklejony do góry okna, żeby koordynator
 * zawsze mógł wrócić, nawet gdy podgląd jest przewijany.
 */
export const MobilePreviewFrame: React.FC<MobilePreviewFrameProps> = ({
  onExit,
  children,
}) => (
  <div className="min-h-screen bg-zinc-800 text-zinc-900">
    <div className="sticky top-0 z-50 border-b border-zinc-700 bg-zinc-900/95 backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          id="btn-mobile-preview-exit"
          onClick={onExit}
          className="flex items-center gap-1.5 rounded-lg border border-zinc-600 bg-zinc-800 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 transition-colors hover:bg-zinc-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Wróć do grafiku
        </button>
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-400">
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          Podgląd mobilny — stan bez zapisywania
        </span>
      </div>
    </div>

    <div className="flex justify-center px-4 py-8 print:hidden">
      <div className="w-full max-w-[414px] overflow-hidden rounded-[2.25rem] border-[10px] border-zinc-950 bg-zinc-50 shadow-2xl">
        <div className="max-h-[calc(100vh-11rem)] overflow-y-auto">{children}</div>
      </div>
    </div>
  </div>
);