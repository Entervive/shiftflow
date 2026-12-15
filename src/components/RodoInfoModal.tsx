import React from "react";
import { ShieldCheck, Trash2, X } from "lucide-react";
import { isTauri } from "../utils/tauriBridge";

interface RodoInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEraseData: () => void;
}

const KEYS = [
  "shiftflow_user_name",
  "shiftflow_autosave",
  "mspdion_user_name",
  "mspdion_autosave",
  "schedule_config",
  "schedule_entries",
];

export const RodoInfoModal: React.FC<RodoInfoModalProps> = ({
  isOpen,
  onClose,
  onEraseData,
}) => {
  if (!isOpen) return null;

  // Wersja natywna (Tauri) nie działa w przeglądarce — komunikaty mówią o aplikacji.
  const storageLabel = isTauri() ? "aplikacji" : "tej przeglądarki";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto border border-zinc-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 bg-zinc-50 sticky top-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-zinc-900">
              Ochrona danych osobowych (RODO)
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 rounded-lg transition-colors"
            aria-label="Zamknij"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 text-sm text-zinc-700">
          <section>
            <h3 className="font-bold text-zinc-900 mb-1">
              Administrator danych
            </h3>
            <p className="text-zinc-600">
              Administratorem danych osobowych przetwarzanych w grafikach jest
              Twoja firma lub organizacja (ADO), która wdraża i udostępnia
              grafiki pracownikom.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-zinc-900 mb-1">
              Jakie dane są przetwarzane
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-zinc-600">
              <li>
                Imię i nazwisko pracownika (twórcy grafiku i z nagłówka
                grafiku),
              </li>
              <li>
                dane wpisywane w grafik: godziny, stanowiska, lokalizacje, rodzaj
                zadań, formy rozliczenia,
              </li>
              <li>
                autor i znacznik czasu rewizji (historia wersji pliku grafiku).
              </li>
            </ul>
          </section>

          <section>
            <h3 className="font-bold text-zinc-900 mb-1">
              Gdzie dane są przechowywane
            </h3>
            <p className="text-zinc-600">
              Aplikacja działa <strong>lokalnie</strong> — dane zapisywane są w
              pamięci {storageLabel} oraz w plikach grafiku (.shiftflow / .mspdion) na Twoim
              urządzeniu. Dane nie są przesyłane ani przechowywane na zewnętrznym serwerze.
            </p>
          </section>

          <section>
            <h3 className="font-bold text-zinc-900 mb-1">Twoje prawa</h3>
            <p className="text-zinc-600">
              Masz prawo dostępu, sprostowania, usunięcia, ograniczenia
              przetwarzania, przenoszenia danych oraz sprzeciwu, a także
              wniesienia skargi do właściwego organu nadzorczego (Prezesa UODO).
            </p>
          </section>

          <section className="border-t border-zinc-200 pt-4">
            <h3 className="font-bold text-zinc-900 mb-1">
              Usuń moje dane z {storageLabel}
            </h3>
            <p className="text-zinc-600 mb-3">
              Trwale usunie z pamięci {storageLabel}: Twoje imię i nazwisko,
              bieżący grafik, autosave i ustawienia. Pliki grafiku zapisane na dysku nie
              są usuwane — usuń je samodzielnie, jeśli są już zbędne.
            </p>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Czy na pewno usunąć wszystkie dane aplikacji z ${storageLabel}? Tej operacji nie można cofnąć.`,
                  )
                ) {
                  KEYS.forEach((k) => {
                    localStorage.removeItem(k);
                    sessionStorage.removeItem(k);
                  });
                  onEraseData();
                }
              }}
              className="flex items-center gap-2 px-4 py-2 border border-red-300 text-red-700 hover:bg-red-50 rounded-lg text-xs font-bold transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Usuń moje dane z {storageLabel}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
