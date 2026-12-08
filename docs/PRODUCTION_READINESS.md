# Gotowosc produkcyjna

## Zakres

Grafik MSPDION jest aplikacja desktopowa Tauri 2 dla macOS. Produkcyjny artefakt budowany jest z frontendem Vite i natywnym wrapperem Rust/Tauri.

Electron, Electron Builder, Express, Gemini API i backend HTTP nie sa wymagane do uruchomienia aplikacji desktopowej i nie sa czescia aktualnej sciezki produkcyjnej.

## Lokalnosc danych

- Grafiki sa przechowywane lokalnie w pamieci aplikacji oraz w plikach `.mspdion` wybranych przez uzytkownika.
- Odczyt i zapis plikow w aplikacji natywnej odbywa sie przez komendy Rust w `src-tauri/src/lib.rs`.
- Drukowanie i eksport PDF sa wykonywane lokalnie.
- Nie ma aktywnego endpointu HTTP ani wywolania zewnetrznego API.
- Fonty i zasoby aplikacji sa pakowane lokalnie; `index.html` nie pobiera fontow z Google.
- CSP ogranicza skrypty, obrazy, style i polaczenia do zasobow aplikacji. Konfiguracja produkcyjna nie dopuszcza polaczen sieciowych.

## Budowanie

Wymagania:

- macOS z Xcode Command Line Tools
- Node.js oraz npm
- Rust i Cargo
- zaleznosci Tauri 2 zainstalowane przez `npm install`

Polecenia kontrolne:

```bash
npm install
npm run lint
npm run build
npm run tauri:build
```

Dla macOS arm64 artefakty sa w `src-tauri/target/aarch64-apple-darwin/release/bundle/`.
Dla buildu universal sa w `src-tauri/target/universal-apple-darwin/release/bundle/`.

## Aplikacja mobilna

Od galezi `feature/mobile-app` projekt zawiera rowniez aplikacje dla pracownikow
(Android, iOS, wersja webowa PWA) oraz eksport grafiku do kalendarza `.ics`.

Szczegolowa dokumentacja zmian i instrukcje budowania wszystkich wariantow
(APK, AAB, `.app`, `.dmg`, Xcode, PWA) znajduja sie w `docs/APLIKACJA_MOBILNA.md`.

## Wynik aktualnego przegladu

- TypeScript: `npm run lint` przechodzi.
- Testy domenowe (generator ICS, silnik zmian, format pliku, daty): `npm run test` przechodza.
- Frontend production build: `npm run build` przechodzi.
- Budowanie aplikacji macOS: `npm run tauri:build` przechodzi (`.app` + `.dmg`).
- Budowanie APK i AAB na Androida: przechodzi (wymaga JDK 21, `docs/APLIKACJA_MOBILNA.md` sekcja 9).
- Budowanie aplikacji iOS: przechodzi, powstaje `src-tauri/gen/apple/build/arm64/Grafik MSPDION.ipa`.
  Xcode 26/27 wymaga skryptu `scripts/build-ios.sh`, ktory omija regresje narzedzi
  (symbole `@_cdecl`, uklad katalogow SwiftPM, brakajace flagi linkowania).
  Xcode 15 i starsze nie wymagaja obejscia.
- Pozostaje ostrzezenie Vite o rozmiarze glownego chunka. Nie blokuje buildu,
  ale warto go obsluzyc przed dalsza optymalizacja.
- Widok planu dnia po wersji timetable (os godzinowa, karty pozycjonowane
  czasowo, numeracja pozycji, wskaznik `TERAZ`/`Trwa teraz`) przeszedl testy
  przegladarkowe na symulowanym telefonie: import prawdziwego pliku
  `real.mspdion` (13 pozycji), przeskakiwanie miedzy dniami i tygodniami,
  przełącznik `Caly tydzien`, usuwanie pozycji po aktualizacji pliku,
  brak danych rozliczeniowych i instytucji, brak bledow konsoli.
- Timetable zajmuje caly ekran `Grafik` — bez kafelka podsumowania (data i
  godziny sa juz na pasku dni). Eksport i zapis `.ics` zostaly w menu trzech
  kropek w prawym górnym rogu naglowka, zamiast plakietki `OFFLINE`.
  Sprawdzone: pobranie `.ics` z 13 wydarzeniami, komunikat o zapisie, zamkniecie
  menu kliknieciem na zewnatrz, przelaczanie przypomnień w menu, badge
  `ZMIENIONO` na karcie zmienionej pozycji.
- Plan jednego dnia rozciaga sie na pelna szerokosc i wysokosc ekranu
  (`h-dvh`, flex, `ResizeObserver` doboru skali osi). Sprawdzone na iPhone 14 Pro
  (393x659), iPhone SE (320x568) i w orientacji poziomej (844x390): brak
  marginesow bocznych, godziny `08:00`/`12:00` nieprzyciete, karty wyrównane
  z podpisami godzin, brak przewijania poziomego i brak podwojnego scrolla.
  W widoku tygodnia oraz w `Ustawieniach` przewijanie dziala poprawnie.
- Przeprojektowano warstwe wizualna aplikacji mobilnej (design system w
  `mobileStyles.ts`: akcent szmaragdowy, cienie Material 3, typografia systemowa),
  przebudowano naglowek, pasek dni z nawigacja tygodni, karty zajec z siatka
  czasu, wskaznikiem `TERAZ` oraz cala karte Ustawien. Sprawdzone testami
  przegladarkowymi: `CLOCK MOVES OK` (wskaznik przesuwa sie z zegarem i po
  powrocie do aplikacji), `SWIPE OK` (gest tygodnia), pelna rozmyka w trybie
  pelnego widoku oraz brak kolizji menu z warstwa zamykajaca.
