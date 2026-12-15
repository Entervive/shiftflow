# ShiftFlow

**Uniwersalna aplikacja desktopowa, webowa (PWA) i mobilna dla firm do tworzenia, udostępniania i pobierania grafików pracy — z eksportem PDF, iCalendar (`.ics`) oraz trybem offline.**

> Universal desktop, web (PWA), and mobile schedule builder & viewer for companies — create, share, and download work schedules with PDF, iCalendar (`.ics`) export, and offline support.

---

## Najważniejsze funkcje

- **Kreator grafików (Desktop / Web):**
  - Interaktywna siatka tygodniowa (15-minutowe sloty, dowolna oś godzinowa, nadpisywanie godzin pracy).
  - Konfiguracja nazwy firmy i **szablonów branżowych** (*Firma ogólna*, *Usługi / Retail / Gastronomia*, *Edukacja / Terapia*).
  - Rozliczanie godzin według formy zatrudnienia (*Etat*, *Zlecenie*, *Inne*), działów/jednostek oraz budżetów/projektów.
  - Praca na folderach z wieloma grafikami, historia zmian (`ScheduleRevision`) oraz cofanie operacji (`Undo`).
  - Druk A4 oraz eksport do **PDF** (grafik + podsumowanie godzin) i **iCalendar (`.ics`)**.

- **Widok pracownika / Pobieranie grafiku (PWA / Android / iOS):**
  - Responsywna agenda dzienna i tygodniowa działająca **w 100% offline** (dane przechowywane lokalnie na urządzeniu).
  - Import plików `.shiftflow`, `.grafik`, `.mspdion` (pełna kompatybilność wsteczna) oraz `.json`.
  - Podświetlanie ostatnich zmian względem poprzedniej wersji grafiku.
  - Eksport całego grafiku lub wybranego zakresu dat do kalendarza systemowego (`.ics` z przypomnieniami `VALARM`).

---

## Uruchomienie projektu

Wymagania: [Bun](https://bun.sh/) (lub Node.js 20+), a do budowania aplikacji natywnych — [Rust & Tauri CLI](https://v2.tauri.app/).

```bash
# Instalacja zależności
bun install

# Tryb deweloperski (Web / PWA)
bun run dev

# Sprawdzenie typów i testy domenowe
bun run lint
bun run test

# Build produkcyjny (Web / PWA)
bun run build
```

### Aplikacja desktopowa i mobilna (Tauri 2)

```bash
# Desktop (macOS / Windows / Linux)
bun run tauri:dev
bun run tauri:build

# Android / iOS
bun run android
bun run ios
```

---

## Format plików

Domyślny format zapisu to **`.shiftflow`** (strukturalny JSON w wersji `1.1`). Aplikacja zachowuje pełną kompatybilność wsteczną i bez problemu otwiera starsze pliki **`.mspdion`** (`1.0` i `1.1`) oraz surowe pliki `.json`.
