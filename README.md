# ShiftFlow

**Uniwersalna aplikacja desktopowa, webowa (PWA) i mobilna dla firm do tworzenia, udostępniania i pobierania grafików pracy — z eksportem PDF, iCalendar (`.ics`) oraz trybem offline.**

> Universal desktop, web (PWA), and mobile schedule builder & viewer for companies — create, share, and download work schedules with PDF, iCalendar (`.ics`) export, and offline support.

---

## Pobieranie gotowej aplikacji (GitHub Releases)

Gotowe paczki instalacyjne są budowane automatycznie w GitHub Actions i publikowane w zakładce **Releases**:

| Platforma | Pliki w Releases | Uwagi instalacyjne |
| --- | --- | --- |
| **macOS** (Apple Silicon & Intel) | `ShiftFlow-macOS-universal.dmg`, `ShiftFlow-macOS-universal.app.tar.gz` | Wymaga zdjęcia atrybutu kwarantanny Gatekeeper (instrukcja poniżej) |
| **Windows** (x64) | `ShiftFlow-windows-x64-setup.exe`, `ShiftFlow-windows-x64.msi` | Standardowy instalator Windows |
| **Linux** (x64) | `ShiftFlow-linux-x64.AppImage`, `.deb`, `.rpm` | Dla AppImage: `chmod +x ShiftFlow-linux-x64.AppImage` |
| **Android (ShiftFlow Viewer)** | `ShiftFlow-Viewer-Android.apk`, `.aab` | Osobna aplikacja dla pracownika; włącz instalację z nieznanych źródeł, aby zainstalować `.apk` |
| **iOS (ShiftFlow Viewer)** | `ShiftFlow-Viewer-iOS-unsigned.ipa` | Osobna aplikacja dla pracownika; niepodpisany pakiet `.ipa` (wymaga podpisania certyfikatem Apple lub instalacji przez AltStore / Sideloadly) |
| **Web / PWA** | `ShiftFlow-web-pwa.zip` | Statyczne pliki do hostingu na dowolnym serwerze HTTP/HTTPS |

### macOS — wyłączenie blokady Gatekeeper („uszkodzona aplikacja” / nieznany deweloper)

Ponieważ automatyczne buildy macOS z GitHub Releases nie są notoryzowane płatnym certyfikatem Apple Developer, macOS Gatekeeper może wyświetlić komunikat o niezweryfikowanym deweloperze lub uszkodzonym pliku.

1. Otwórz pobrany plik `ShiftFlow-macOS-universal.dmg` i przeciągnij **ShiftFlow.app** do folderu **Aplikacje (`/Applications`)**.
2. Otwórz **Terminal** i usuń atrybut kwarantanny poleceniem:

```bash
xattr -cr /Applications/ShiftFlow.app
```

Po wykonaniu tej komendy aplikacja uruchomi się normalnie.

---

## Najważniejsze funkcje

- **Kreator grafików (Desktop / Web):**
  - Interaktywna siatka tygodniowa (15-minutowe sloty, dowolna oś godzinowa, nadpisywanie godzin pracy).
  - Konfiguracja nazwy firmy i **szablonów branżowych** (*Firma ogólna*, *Usługi / Retail / Gastronomia*, *Edukacja / Terapia*).
  - Rozliczanie godzin według formy zatrudnienia (*Etat*, *Zlecenie*, *Inne*), działów/jednostek oraz budżetów/projektów.
  - Praca na folderach z wieloma grafikami, historia zmian (`ScheduleRevision`) oraz cofanie operacji (`Undo`).
  - Druk A4 oraz eksport do **PDF** (grafik + podsumowanie godzin) i **iCalendar (`.ics`)**.

- **Widok pracownika / Pobieranie grafiku (PWA / Android / iOS):**
  - Natywne aplikacje Android i iOS są osobną aplikacją **ShiftFlow Viewer** (nie zawierają edytora desktopowego).
  - Responsywna agenda dzienna i tygodniowa działająca **w 100% offline** (dane przechowywane lokalnie na urządzeniu).
  - Import plików `.shiftflow`, `.grafik`, `.mspdion` (pełna kompatybilność wsteczna) oraz `.json`.
  - Podświetlanie ostatnich zmian względem poprzedniej wersji grafiku.
  - Eksport całego grafiku lub wybranego zakresu dat do kalendarza systemowego (`.ics` z przypomnieniami `VALARM`).

---

## Automatyczne wydania (GitHub Actions)

Workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) automatycznie buduje wszystkie platformy (macOS Universal, Windows, Linux, Android, iOS oraz Web/PWA) i tworzy GitHub Release wyłącznie wtedy, gdy wszystkie buildy zakończą się powodzeniem. Wydanie uruchamia się:

1. **Po wypchnięciu taga wersji:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
2. **Ręcznie z GitHub UI:** zakładka **Actions** → **Release Builds (Desktop & Mobile)** → **Run workflow** (z podaniem taga, np. `v1.0.0`).

### Opcjonalne sekrety do podpisywania Androida

Domyślnie workflow podpisuje plik `ShiftFlow-Viewer-Android.apk` jednorazowym kluczem CI, dzięki czemu można go od razu zainstalować na telefonie. Aby zachować możliwość instalowania aktualizacji na istniejącej instalacji (lub publikować w Google Play), dodaj stały klucz w **Settings → Secrets and variables → Actions**:
- `ANDROID_KEYSTORE_BASE64` — zakodowany w base64 plik `.jks` / `.keystore`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

---

## Uruchomienie lokalne (Development)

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
