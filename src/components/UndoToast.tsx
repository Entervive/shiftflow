import React from "react";
import { RotateCcw, X } from "lucide-react";
import { UndoAction } from "../types";

interface UndoToastProps {
  lastAction: UndoAction | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({
  lastAction,
  onUndo,
  onDismiss,
}) => {
  if (!lastAction) return null;

  return (
    <div
      id="undo-toast"
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-zinc-900 text-white px-4 py-3 rounded-lg shadow-xl border border-zinc-700 animate-in fade-in slide-in-from-bottom-3 duration-200 print:hidden"
    >
      <div className="flex flex-col">
        <span className="text-xs text-zinc-400 font-medium">
          Wykonano akcję
        </span>
        <span className="text-sm font-semibold text-zinc-100">
          {lastAction.description}
        </span>
      </div>

      <div className="flex items-center gap-2 ml-4">
        <button
          id="btn-toast-undo"
          onClick={onUndo}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold rounded shadow transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Cofnij
        </button>

        <button
          id="btn-toast-dismiss"
          onClick={onDismiss}
          className="p-1 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 rounded transition-colors"
          title="Zamknij powiadomienie"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
