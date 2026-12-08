# Aplikacja mobilna dla pracowników MSPDION

Dokumentacja funkcjonalności dodanej w gałęzi `feature/mobile-app` oraz instrukcje
budowania wszystkich wariantów aplikacji: aplikacji na komputer (macOS), pliku APK
na Androida, aplikacji na iOS i wersji webowej (PWA).

---

## 1. Co zostało zrobione — skrót

| Obszar | Stan |
| --- | --- |
| Aplikacja dla pracownika (Android / iOS / PWA) | gotowa, przetestowana w przeglądarce |
| Podgląd planu tygodnia z podziałem etat / zlecenie | gotowy |
| Oznaczanie zmienionych zajęć na karcie (plakietka „Zmieniono”) | gotowe |
| Plan dnia na pionowej osi czasu (timetable) z numeracją zajęć | gotowy |
| Wskaźnik bieżącej godziny oraz plakietka „Trwa teraz” | gotowe |
| Eksport do kalendarza (.ics) + arkusz udostępniania | gotowy |
| Przypomnienia o podejściu zajęć | gotowe |
| Praca offline / instalacja na ekranie głównym | gotowa |
| Format pliku `.mspdion` w wersji 1.1 (daty + strukturalne zmiany) | gotowy, wstecznie zgodny |
| Budowanie APK na Androida | zweryfikowane, plik powstaje |
| Budowanie aplikacji na iOS | zweryfikowane — powstaje `.ipa` (3,0 MB) |
| Aplikacja na macOS (`.app` + `.dmg`) | zweryfikowane |

---

## 2. Jak to działa — przepływ pracy

```
   KOORDYNATOR (komputer)                    PRACOWNIK (telefon)
   ┌──────────────────────────┐             ┌──────────────────────────┐
   │ Generator grafików       │             │ Grafik MSPDION           │
   │ (niezmieniony sposób     │             │                          │
   │  pracy)                  │             │ • plan tygodnia          │
   │                          │   plik      │ • historia zmian         │
   │ • wpis może mieć datę   │  .mspdion   │ • przypomnienia          │
   │ • każda zmiana jest      │ ──────────► │ • kalendarz              │
   │   zapisywana jako        │  e-mail /   │                          │
   │   różnica pól            │  WeTransfer │ działa offline          │
   └──────────────────────────┘             └──────────────────────────┘
```

Aplikacja mobilna jest **wyłącznie do odczytu**. Grafik tworzy koordynator
na komputerze, a pracownik otrzymuje gotowy plik `.mspdion` i importuje go
na telefonie. Dzięki temu:

* nie ma potrzeby tworzenia konta ani serwera,
* dane (imiona dzieci uczestniczących w zajęciach) nie opuszczają urządzenia,
* aplikacja działa bez internetu.

---

## 3. Zmiany wprowadzone w kodzie

### 3.1 Model danych

| Plik | Zmiana |
| --- | --- |
| `src/types.ts` | `ScheduleEntry.date?: string` — opcjonalna data ISO `YYYY-MM-DD`; brak daty oznacza powtarzalny wpis tygodniowy (zachowanie zgodne z dotychczasowym modelem). `ScheduleConfig.validTo?: string` — koniec obowiązywania grafiku. Nowe typy: `RevisionAction`, `EntryChangeKind`, `TrackedEntryField`, `FieldChange`, `EntryDiff`, `ScheduleRevision`. |
| `src/utils/mspdionFormat.ts` | Format pliku `1.0` → `1.1`. Do pliku dochodzą strukturalne zmiany (`ScheduleRevision.changes`), znaczniki `publishedAt` i `publishCount`. Parser czyta **obie** wersje, więc stare pliki nadal się otwierają. |

### 3.2 Nowe moduły dziedzinowe

| Plik | Odpowiedzialność |
| --- | --- |
| `src/utils/changeLog.ts` | Wyliczanie różnic między wpisami (`diffEntries`), budowanie rewizji, mapowanie `id wpisu → ostatnia zmiana`, opisy po polsku. |
| `src/utils/mobileDates.ts` | Operacje na dacieach: początek tygodnia (poniedziałek), numer tygodnia ISO, rozwijanie wpisu bez daty na konkretny dzień, agenda tygodnia, formatowanie `9 marca 2026 r.`. |
| `src/utils/calendarIcs.ts` | Generator plików kalendarza `.ics` zgodny z RFC 5545 (zawiwanie linii co 75 oktetów, escapowanie, `RRULE` dla wpisów powtarzalnych, alarmy `VALARM`). |
| `src/utils/mobileStore.ts` | Magazyn danych na urządzeniu (`localStorage`), import pliku, liczenie nieprzeczytanych zmian. |
| `src/utils/nativeBridge.ts` | Jeden punkt dostępu do API natywnych: rozpoznanie platformy, udostępnianie pliku, selektor pliku, powiadomienia. Każda funkcja sprawdza dostępność API i w razie braku zwraca wynik neutralny — dzięki temu ten sam kod działa w PWA, w aplikacji natywnej i na komputerze. |

### 3.3 Interfejs aplikacji mobilnej (`src/components/mobile/`)

| Komponent | Rola |
| --- | --- |
| `MobileApp.tsx` | Korzeń aplikacji: trzy zakładki, nawigacja tygodni, przypomnienia, obsługa importu. |
| `MobileImportScreen.tsx` | Ekran pierwszego uruchomienia: wybór pliku, przeciągnij i upuść, wklejenie zawartości. |
| `MobileWeekBar.tsx` | Pasek tygodnia z nawigacją i zegarem dni (kropka = są zajęcia, liczba = suma godzin). |
| `MobileAgenda.tsx` | Lista dni z kartami zajęć oraz podsumowanie etat / zlecenie. |
| `MobileShiftCard.tsx` | Karta zajęć z rozwijaniem szczegółów i oznaczeniem zmiany. |
| `MobileExportSheet.tsx` | Arkusz eksportu do kalendarza z podglądem liczby wydarzeń i opcją alarmów. |
| `MobileSettingsTab.tsx` | Przypomnienia, wczytanie nowszej wersji pliku, trwałe usunięcie danych. |
| `MobileTabBar.tsx`, `MobileHeader.tsx`, `mobileStyles.ts` | Pasek zakładek, nagłówek, wspólne style i poprawna polska odmiana po liczebniku. |

### 3.4 Zmiany w aplikacji na komputer

| Plik | Zmiana |
| --- | --- |
| `src/components/AddEntryModal.tsx` | Wybór między wpisem **powtarzalnym co tydzień** a **jednorazowym (konkreta data)**. Walidacja zgodności daty z wybranym dniem tygodnia. |
| `src/components/ConfigModal.tsx` | Pole „Grafik obowiązuje do” wyznaczające zakres powtarzania w kalendarzu. |
| `src/components/HeaderBar.tsx` | Nowa sekcja menu **Plik** → *Aplikacja mobilna*: „Kalendarz (.ics)” oraz „Podgląd mobilny”. |
| `src/App.tsx` | Zamiast samych opisów tekstowych dziennik zapisuje strukturalne różnice pól. Każde zapisanie pliku dostaje znacznik wersji `publishedAt` / `publishCount`. Obsługa eksportu `.ics`. |
| `src/main.tsx` | Wybór widoku: aplikacja mobilna na telefonie, wersja na komputer; można wymusić parametrami `?view=mobile` / `?view=desktop`. |

### 3.5 Konfiguracja projektu

| Plik | Zmiana |
| --- | --- |
| `src-tauri/tauri.conf.json` | Minimalna wersja systemu iOS `16.0`, CSP rozszerzone o `ipc:`, `asset:` i `worker-src` (potrzebne dla PWA). |
| `src-tauri/capabilities/mobile.json` | **Nowy plik.** Uprawnienia tylko Androida/iOS: powiadomienia, otwieranie plików, odczyt z pamięci telefonu, rozpoznanie systemu. |
| `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs` | Rejestracja wtyczek `notification`, `opener`, `fs`, `os`. Zależność `objc` ograniczona do komputerów — bez tego nie da się zbudować dla Androida. |
| `src-tauri/gen/android/.../AndroidManifest.xml` | Uprawnienie `POST_NOTIFICATIONS` (Android 13+) i `VIBRATE`. |
| `src-tauri/gen/android/.../res/xml/file_paths.xml` | Ścieżka `files-path` — bez niej system nie pozwala udostępnić pliku `.ics` kalendarzowi. |
| `vite.config.ts` | `vite-plugin-pwa` (działanie offline i instalacja na ekranie głównym). |
| `index.html` | Metadane PWA, `viewport-fit=cover`, ikony. |
| `package.json` | Skrypty `test`, `tauri:android`, `tauri:ios`. |

---

## 4. Zmiana formatu pliku — szczegóły

Wersja `1.1` dodaje trzy rzeczy. Wszystkie są **opcjonalne**, więc grafik zapisany
przez starszą wersję programu wciąż otwiera się poprawnie.

```jsonc
{
  "format": "MSPDION_SCHEDULE",
  "version": "1.1",

  // NOWE — konkretna data zajęć (ISO). Brak pola = wpis powtarzalny co tydzień.
  "entries": [
    { "day": "poniedziałek", "startTime": "08:00", "endTime": "09:00", "…" : "…",
      "date": "2026-03-09" },
    { "day": "środa", "startTime": "14:00", "endTime": "15:00", "…" : "…" }
  ],

  // NOWE — strukturalne różnice zamiast samego opisu tekstowego
  "revisions": [
    {
      "id": "revision-…", "author": "Anna Kowalska (Koordynator)",
      "timestamp": "2026-10-08T13:34:34.606Z",
      "summary": "zmieniono 2", "action": "edit", "entryCount": 14,
      "changes": [
        { "kind": "modified", "entryId": "entry-…", "day": "poniedziałek",
          "startTime": "07:30", "endTime": "08:30", "label": "Zuzanna Nowak",
          "fields": [
            { "field": "startTime", "label": "Godzina rozpoczęcia",
              "before": "08:00", "after": "07:30" }
          ] }
      ]
    }
  ],

  // NOWE — wersja przekazana pracownikom
  "publishedAt": "2026-10-08T13:34:34.606Z",
  "publishCount": 7
}
```

**Dlaczego różnice są strukturalne, a nie tekstowe?** Aplikacja mobilna musi
pokazać pracownikowi *co dokładnie* się zmieniło („Godzina rozpoczęcia: 08:00 → 07:30”),
oznaczyć zmienioną pozycję w agendzie i policzyć nieprzeczytane zmiany. Z samego
opisu tekstowego da się wyciągnąć tylko pierwszą linię.

Dla wpisów dodanych i usuniętych lista `fields` jest pusta — pracownik widzi komplet
danych pozycji (dzień, godziny, tytuł) w nagłówku zmiany, a wyliczanie wszystkich
pól z etykietą „dodano” tylko zaśmiecałoby historię. Pole po polu ma sens przy modyfikacji.

---

## 5. Eksport do kalendarza

Generator tworzy plik zgodny z RFC 5545. Świadome decyzje projektowe:

* **Czasy jako „floating local time”** — bez `TZID` i bez bloku `VTIMEZONE`.
  Dzięki temu plik poprawnie otwiera Google Calendar, Apple Calendar i Outlook
  bez dostarczania definicji strefy czasowej, a godziny zajęć są interpretowane
  w strefie użytkownika.
* **Wpisy bez daty → seria tygodniowa** `RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=…`.
* **Wpisy z datą → pojedyncze wydarzenie.**
* **Zawiwanie linii co 75 oktetów** liczone w bajtach UTF-8, nie w znakach —
  inaczej linie z polskimi znakami przekraczałyby limit i zostałyby odrzucone.
* **Identyfikatory `UID` w ASCII** — dzień tygodnia i godzina są czyszczone,
  żeby `UID` nie zawierał polskich liter ani dwukropków.
* **`DTSTART` wyrównany do poniedziałku.** Wpisy bez daty opisują powtarzalny
  tydzień, a `validFrom` bywa dowolnym dniem (np. `17.09.2026` to czwartek).
  Bez wyrównania seria `BYDAY=WE` dostawała `DTSTART` w sobotę, przez co kalendarz
  pomijał pierwszy tydzień zajęć.
* **Zakres serii** bierze się z `validFrom` / `validTo`. Uwaga: te daty są
  zapisywane jako `DD.MM.RRRR`, a nie ISO, więc przed użyciem przechodzą przez
  `dateToIso()`. Bez tej normalizacji seria obejmowałaby losowy zakres.
* **Ochrona przed olbrzymim plikiem** — powtarzanie jest przycinane do 60 tygodni.

### Co widzi pracownik w aplikacji

Zgodnie z powyższym aplikacja mobilna **nie pokazuje w ogóle** danych
rozliczeniowych. Nie ma plakietki formy rozliczenia na karcie zajęć, nie ma wiersza
„Instytucja”, a podsumowanie tygodnia podaje jedynie sumę godzin (bez podziału na
etat i zlecenie). Kolor pasa na karcie zajęć oznacza stan (`trwa teraz`, `następne`),
a nie formę rozliczenia. Dane rozliczeniowe pozostają wyłącznie w wersji
komputerowej, gdzie są potrzebne koordynatorowi.

### Dzień domyślny i wskaźnik aktywnego okna

Podobnie jak w systemach kadrowych aplikacja otwiera się na **dzisiejszym dniu
roboczym**. W weekend (grafik ma tylko poniedziałek–piątek) przeskakuje na
najbliższy poniedziałek, żeby nie otwierać się na pustym dniu. Przy przesuwaniu
o tydzień zaznaczenie przenosi się na ten sam dzień tygodnia.

Plan dnia rysowany jest jako **timetable**: pionowa oś godzinowa wyliczana z
ustawień grafiku, a każde zajęcie dostaje kartę pozycjonowaną proporcjonalnie
do trwania — przerwa między zajęciami jest widoczna jako pusty pionowy odstęp.
Karty są numerowane w kolejności godzin (1, 2, 3…), żeby pracownik mógł
odwołać się do konkretnej pozycji w rozmowie z koordynatorem.

W dzisiejszym dniu agenda pokazuje:

* **pasek `TERAZ 12:30`** — pozycję czasu rysowaną między kartami zajęć,
* **plakietkę `TRWA TERAZ`** — na zajęciu, które właśnie trwa (zielona krawędź),
* **pasek dni** — zakładki `pon, 12.10` z liczbą godzin; przewijanie tygodnia
  przewija pasek do zaznaczonego dnia,
* **przełącznik `Cały tydzień`** — wraca do widoku wszystkich dni tygodnia.

W widoku tygodnia każdy dzień ma własną sekcję z nagłówkiem dnia, sumą godzin
i liczbą zmienionych pozycji. Wskaźnik `TERAZ` pojawia się wyłącznie dla
dzisiejszego dnia — w pozostałnych dniach nie ma sensu pokazywać „teraz”.

Timetable zajmuje **cały ekran `Grafik`** — bez marginesów bocznych i bez
kafelka podsumowania (data i liczba godzin są już na pasku dni). Oś godzinowa
z kartami zajęć wypełnia widok od paska tygodnia aż po pasek zakładek.

Skala pionowa w widoku jednego dnia dobierana jest do wysokości ekranu
(`ResizeObserver`), więc karty i podpisy godzin pozostają wyrównane także po
obrocie telefonu. Gdy plan nie mieści się w ekranie (orientacja pozioma,
bardzo krótki grafik), wracamy do stałej skali i przewijamy wewnątrz planu —
strona nie przewija się równolegle. Widok tygodnia i `Ustawienia` przewijają
się normalnie w obszarze `<main>`.

Zmienione pozycje mają na karcie bursztynową obwódkę, pasek po lewej i
plakietkę `ZMIENIONO`.

### Wygląd i design system

Aplikacja trzyma się jednego zestawu reguł wizualnych (`src/components/mobile/mobileStyles.ts`):

* **Akcent szmaragdowy** (`emerald-600`) wyłącznie dla stanów aktywnych: wybrany
  dzień, trwające zajęcia, przełącznik włączony, aktywna zakładka. Wszystko
  inne jest neutralne, dzięki czemu kolor zawsze oznacza „patrz tutaj”.
* **Cienie** typu Material 3 / iOS (`ELEVATION`) zamiast grubych obwodek.
* **Typografia** — systemowa skala (SF Pro / Roboto) z `tracking-tight` w
  nagłówkach i `tabular-nums` przy godzinach oraz liczbach.

Kluczowe elementy:

| Element | Realizacja |
| --- | --- |
| Nagłówek | awatar z inicjałami, imię pracownika, rok szkolny jako plakietka; nazwa pliku schodzi do drobnego chipu pod nagłówkiem |
| Pasek dni | kafelki z dniem, datą i liczbą godzin; aktywny dzień wypełniony akcentem, „dziś” oznaczone kropką |
| Nawigacja tygodni | segmenty `‹ ›`, zakres „12 – 16.10.2026”, pigułka `Cały tydzień`; dodażenie gestu przesunięcia palcem |
| Karta zajęcia | nazwa (najmocniejszy), godziny (średnia waga), miejsce i terapia (wyciszone) + dyskretna plakietka numeru |
| Wskaźnik `TERAZ` | pulsująca kropka, gradientowa linia i plakietka z godziną; **przesuwa się z czasem** (odświeżany co 15 s oraz przy powrocie do aplikacji) |
| Siatka czasu | linia co godzinę i subtelna co pół godziny — przerwy między zajęciami czytelne od razu |
| Ustawienia | trzy grupy kart (Powiadomienia, Dane grafiku, Prywatność), iOS-style przełączniki, segmenty czasu w jednym kontenerze |
| Pasek zakładek | blur tła, aktywna zakładka w akcencie z „pigułką” pod ikoną |

### Menu trzech kropek (⋮)

W prawym górnym rogu nagłówka zamiast plakietki `OFFLINE` jest przycisk `⋮`
z akcjami drugorzędnymi:

| Pozycja menu | Działanie |
| --- | --- |
| `GRAFIK DZIAŁA OFFLINE` | informacja (nie klikalna) |
| `Dodaj do kalendarza…` | otwiera arkusz eksportu |
| `Zapisz plik .ics` | zapisuje plik od razu, bez arkusza |
| `Przypomnienia` | przełącznik (`WYŁĄCZONE` / `WŁĄCZONE`) |
| `Usuń grafik z urządzenia` | kasuje zapisany grafik (nie pokazywane w podglądzie) |

Menu zamyka się po kliknięciu poza nim. Po `Zapisz plik .ics` na dole ekranu
pojawia się komunikat z nazwą pliku i liczbą wydarzeń (albo treścią błędu,
np. brak uprawnień do zapisu).

### Co trafia do pliku `.ics`

Świadomie **nie przenosimy** danych rozliczeniowych ani historii zmian:

| Pole w grafiku | W pliku `.ics` | Dlaczego |
| --- | --- | --- |
| dzień, godziny | ✅ `DTSTART` / `DTEND` | plan pracy |
| `subject` | ✅ `SUMMARY` | co to za zajęcia |
| `therapy` | ✅ `DESCRIPTION` | rodzaj zajęć |
| `location` | ✅ `LOCATION` | gdzie pracownik musi być |
| `room` | ✅ w `LOCATION` | typ zajęć |
| `orderType`, `orderName` | ❌ | rozliczenia — sprawa koordynatora |
| `funding` | ❌ | jw. |
| `institution` | ❌ | jw. |
| historia zmian | ❌ | jw. |

Plik `.ics` trafia na prywatny telefon pracownika do jego kalendarza, więc danych
finansowych nie umieszczamy w nim — nie tylko z powodu objętości, lecz dlatego, że
to informacje należące do koordynatora, nie do pracownika. Koordynator nadal ma
pełne dane rozliczeniowe w wersji komputerowej (`Rozliczenia (PDF)`).

Opcjonalnie do każdego wydarzenia dokładany jest alarm `VALARM` (`TRIGGER:-PT60M`).
**To jest najskuteczniejszy sposób na przypomnienia „w tle”**: o nim przypomina
aplikacja kalendarza telefonu, nawet gdy Grafik MSPDION jest zamknięty. Powiadomienia
w aplikacji (włączane w Ustawieniach) działają natychmiast i służą do ostrzegania
o nadchodzących zajęciach podczas pracy z aplikacją.

---

### Pasek zakładek a przewijanie treści

Pasek zakładek jest elementem `position: fixed` przy dolnej krawędzi. Treść
dostaje zapas dolny liczony z **zmierzonej wysokości paska** (zmienna CSS
`--mobile-tabbar-h`, aktualizowana przez `ResizeObserver`), a nie ze stałej
wartości. Dzięki temu nic nie chowa się pod paskiem niezależnie od:

* bezpiecznego obszaru urządzenia (`env(safe-area-inset-bottom)` — na iPhone
  z paskiem HOME to 34 px),
* rozmiaru czcionki systemowej i ustawień „Większy tekst”.

Zmienna jest publikowana przez sam `MobileTabBar`, więc dodanie kolejnej
zakładki albo zmiana jej wysokości nie wymaga aktualizacji CSS w `MobileApp`.

## 6. Wymagania do budowania

### Wspólne

* Node.js 20+ oraz Bun (`bun install`)
* Rust wraz z `rustup`
* Xcode (tylko dla iOS)

### Android

* Android Studio **lub** SDK + NDK + Build-Tools zainstalowane ręcznie
* **JDK 21** — ważne: Gradle w projekcie Tauri nie obsługuje JDK 25 i budowa
  kończy się błędem `Unsupported class file major version 69`.
* Zmienne środowiskowe:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21      # brew install openjdk@21
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$PATH"
```

### iOS

* Xcode z zainstalowanym **iOS SDK** oraz przynajmniej jednym **symulatorem iOS**
  (`xcodebuild -downloadPlatform iOS`)
* CocoaPods: `brew install cocoapods`
* XcodeGen — instaluje się razem z CocoaPods (`brew install xcodegen`)
* Komponent `llvm-tools` dla Rusta: `rustup component add llvm-tools`
  (potrzebny przy Xcode 26/27 — patrz [sekcja 10](#10-ios--projekt-xcode))

---

## 6a. Skrypty budowania — zestawienie

W repozytorium są dwa skrypty, które ustawiają wymagane zmienne środowiskowe
i omijają znane regresje narzędzi. Używaj ich zamiast wywoływania CLI bezpośrednio:

| Skrypt | Równoważność | Rola |
| --- | --- | --- |
| `bun run android` | `scripts/build-android.sh` | znajduje JDK 21 i Android SDK, wstawia brakujące `projectDir` do szablonu Gradle, buduje APK i AAB |
| `bun run ios` | `scripts/build-ios.sh` | omija regresje Xcode 26/27 (symbole `@_cdecl`, układ katalogów SwiftPM, brakujące flagi `-l`), buduje `.ipa` |

Dodatkowo:

```bash
scripts/fix-ios-swift-symbols.sh [katalog-docelowy]   # sama poprawka symboli i archiwów
```

Przydatne, gdy `build-ios.sh` zgłosi problem z archiwami po ręcznym
`cargo clean --target aarch64-apple-ios`.

## 7. Pierwsze uruchomienie po sklonowaniu repozytorium

Projekty natywne (`src-tauri/gen/android`, `src-tauri/gen/apple`) są już w repozytorium,
więc zwykle nie trzeba ich generować. Jeśli trzeba je odtworzyć:

```bash
bun install
bun run tauri android init   # projekt Android Studio
bun run tauri ios init       # projekt Xcode (potrzebne CocoaPods)
```

---

## 8. Aplikacja na komputer (macOS) — `.app` i `.dmg`

```bash
bun run tauri:build
```

Wynik:

```
src-tauri/target/release/bundle/macos/Grafik MSPDION.app
src-tauri/target/release/bundle/dmg/Grafik MSPDION_0.1.0_aarch64.dmg
```

Tryb pracy z serwerem deweloperskim:

```bash
bun run tauri:dev
```

Zweryfikowano: budowanie przebiega bez błędów, powstaje `.app` (12,4 MiB) i `.dmg` (4,2 MiB).

---

## 9. Android — plik APK

```bash
bun run android                 # skrypt ustawia JDK 21 i Android SDK za Ciebie
```

albo ręcznie:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$PATH"
bun run tauri:android build --debug
```

Wynik (weryfikowane):

```
src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
src-tauri/gen/android/app/build/outputs/bundle/universalDebug/app-universal-debug.aab
```

Instalacja na telefonie:

```bash
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

Wersja do Google Play (Android App Bundle):

```bash
bun run android --apk --aab
```

> **Uwaga o rozmiarze.** Wersja `--debug` jest bardzo duża, bo zawiera symbole
> debugowania dla czterech architektur (arm64-v8a, armeabi-v7a, x86, x86_64).
> Do Google Play należy wysyłać wersję `--apk` (lub `--aab`), a do testów na
> konkretnym telefonie można ograniczyć architektury:
> `--target aarch64`, `--target armv7`, `--target i686` lub `--target x86_64`.

### Zweryfikowany wynik

```
package: pl.mspdion.grafik.debug
application-label: Grafik MSPDION
uses-permission: android.permission.INTERNET
uses-permission: android.permission.POST_NOTIFICATIONS
uses-permission: android.permission.VIBRATE
lib/arm64-v8a/libapp_lib.so
lib/armeabi-v7a/libapp_lib.so
lib/x86/libapp_lib.so
lib/x86_64/libapp_lib.so
```

### Poprawka w szablonie Gradle

W wygenerowanym projekcie Gradle (`gen/android/buildSrc/.../RustPlugin.kt`)
dodano jedną linię:

```kotlin
projectDir = project.projectDir.absolutePath
```

Bez niej budowanie przerywa się komunikatem:

```
> In plugin 'rust' type 'BuildTask' property 'projectDir' doesn't have a configured value.
```

`BuildTask.projectDir` jest oznaczone jako wymagane `@Input`, ale szablon
generowany przez `tauri android init` nigdy go nie ustawia — Gradle 8.14 weryfikuje
to na etapie konfiguracji i przerywa budowę. Linia przywraca działanie projektu
Android. **Jeśli regenerujesz projekt (`bun run tauri:android init`), wklej ją
ponownie.**

---

## 9a. Otwieranie pliku `.mspdion` na telefonie

**Nie jest to wina pliku.** Plik `.mspdion` jest zwykłym JSON-em i parser przyjmuje go
bez problemu (format `1.1`, 13 wpisów → agenda, sumy godzin, eksport kalendarza).
Problem dotyczy **selektora plików**: system ukrywa plik, więc nie da się go wybrać.

Dlaczego filtrowanie po `.mspdion` nie działa na żadnej z platform:

| Platforma | Zachowanie filtra | Skutek |
| --- | --- | --- |
| Android | `ACTION_OPEN_DOCUMENT` przyjmuje **wyłącznie typy MIME**; nieznane rozszerzenie jest odrzucane | plik nie pojawia się na liście |
| iOS | wtyczka tworzy `UTType(filenameExtension: "mspdion")`, czyli **typ dynamiczny** | pasuje tylko do plików sklasyfikowanych dokładnie tak przez system; plik z iCloud Drive jest typowany jako `public.json` (na podstawie zawartości), więc filtr go ukrywa |
| `<input type="file" accept=".mspdion">` | przeglądarki WebView na telefonie mapują rozszerzenia na typy MIME | plik ukryty z listy |

Rozwiązanie zastosowane w aplikacji (`src/utils/nativeBridge.ts`):

| Środowisko | Filtr selektora | `accept` |
| --- | --- | --- |
| Android | `*/*` — wszystkie pliki | `*/*` |
| iOS | `public.json`, `public.data` | `*/*` |
| Komputer | `mspdion`, `json` | `.mspdion,.json,application/json` |

Po wyborze rozszerzenie sprawdza sama aplikacja (`isScheduleFileName`), więc plik
o innym rozszerzeniu zostaje odrzucony z komunikatem po polsku, a nie zniknie
po cichu.

Dodatkowo ustawiono `fileAccessMode: 'copy'` — plik jest kopiowany do pamięci
aplikacji, więc `readFile` działa również wtedy, gdy system udostępnia go przez
adres `content://` zamiast zwykłą ścieżkę.

**Co warto zrobić pracownikowi:** pobrać plik .mspdion np. przez WeTransfer
albo e-mail i zapisać go **w pamięci urządzenia** (na iOS: „Pliki” → „Pobrane”,
na Androidzie: „Pliki” → „Download”). Pliki w iCloud Drive bywają typowane
niestandardowo, choć po tej poprawce powinny być widoczne.

Otwieranie pliku przez **dotknięcie** w menedżerze plików (chcemy, by aplikacja
pokazała się na liście „Otwórz za pomocą”) nie jest obsłużone — wymaga własnego
`intent-filter` i kodu w `MainActivity.kt`.

## 10. iOS — projekt Xcode

Projekt wygenerowany w `src-tauri/gen/apple/app.xcodeproj` (schemat `app_iOS`).

> **Nie otwieraj projektu w Xcode i nie naciskaj Run.** Faza `Build Rust Code`
> w projekcie Xcode wymaga uruchomionego `tauri ios build` — samo Xcode nie
> dostarcza konfiguracji, więc build kończy się błędem
> `Command PhaseScriptExecution failed with a nonzero exit code`
> oraz `failed to read …/cli-options-server.json`.
> Prawidłowy punkt wejścia to zawsze `scripts/build-ios.sh` (lub `tauri ios build`).

```bash
scripts/build-ios.sh                # na urządzenie (arm64)
scripts/build-ios.sh --simulator    # na symulator
```

### Problemy z Xcode 26/27 i jak je rozwiązać

Xcode 26 i 27 wprowadzają regresje, które uniemożliwiają zwykłe `tauri ios build`.
Skrypt `scripts/build-ios.sh` omija je automatycznie; poniżej opis, co dokładnie
naprawia i dlaczego.

**1. Symbole `@_cdecl` stają się lokalne.** Xcode 26/27 zmienia sposób eksportowania
symboli `@_cdecl` w statycznych bibliotekach Swift — zamiast symboli globalnych (`T`
w `nm`) powstają lokalne (`t`). Warstwa łącząca Swift i Rust (`swift-rs`) ma to
naprawiać przez `llvm-objcopy`, ale jej filtr obejmuje wyłącznie moduł o nazwie
pakietu. W archiwum `libTauri.a` naprawia więc tylko `_register_plugin`, a funkcje
z `SwiftRs.o` (`_release_object`, `_retain_object`, `_string_from_bytes`) zostają
lokalne i linker zgłasza:

```
Undefined symbols for architecture arm64:
  "_release_object", referenced from: … libswift_rs…rlib
  "_retain_object", referenced from: … libswift_rs…rlib
  "_string_from_bytes", referenced from: … libswift_rs…rlib
```

**2. Zmieniony układ katalogów SwiftPM.** Archiwa lądują w
`out/Products/<Konfiguracja>-<platforma>`, a `cargo:rustc-link-search` wskazuje na
katalog `<konfiguracja>`, który po zakończeniu budowy bywa pusty.

**3. `cargo:rustc-link-lib` nie dociera do linkowania.** Build scripty wtyczek
wypisują `cargo:rustc-link-lib=static=Tauri`, ale flagi `-lTauri` nie trafiają do
polecenia linkera — archiwum w ogóle nie jest przekazywane.

Dlatego `scripts/build-ios.sh` wykonuje trzy kroki: buduje pakiety Swift (błąd
linkowania jest w tym momencie oczekiwany), promuje symbole do globalnych i kopiuje
archiwa do właściwych katalogów, a następnie buduje ponownie z jawnymi flagami
`-L` / `-l` odczytanymi z build scriptów.

Skrypt wymaga komponentu `llvm-tools`:

```bash
rustup component add llvm-tools
```

Na Xcode 15 i starszych skrypt nie jest potrzebny — samo `bun run tauri:ios build`
działa prawidłowo.

### Zweryfikowany wynik

```
src-tauri/gen/apple/build/arm64/Grafik MSPDION.ipa   (3,0 MB)

CFBundleIdentifier      = pl.mspdion.grafik
CFBundleName            = Grafik MSPDION
CFBundleShortVersionString = 0.1.0
MinimumOSVersion        = 16.0
```

### Instalacja na telefonie

Do zainstalowania na prawdziwym urządzeniu potrzebny jest certyfikat Apple —
ustaw `bundle.iOS.developmentTeam` w `src-tauri/tauri.conf.json` albo zmienną
środowiskową `APPLE_DEVELOPMENT_TEAM`.

Do szybkich testów wygodniejszy jest symulator:

```bash
scripts/build-ios.sh --simulator
xcrun simctl boot "iPhone 17"
xcrun simctl install booted "src-tauri/gen/apple/build/aarch64-simulator-grafik-mspdion/Payload/Grafik MSPDION.app"
```

---

## 11. Wersja webowa (PWA)

Aplikacja mobilna działa również w przeglądarce, bez instalacji czegokolwiek:

```bash
bun run dev     # http://localhost:3000
bun run build   # dist/ — gotowe do wystawienia na statycznym hostingu
```

Wersja produkcyjna zawiera `dist/sw.js` (service worker) i `dist/manifest.webmanifest`,
więc pracownik może zainstalować ją na telefonie przez „Dodaj do ekranu głównego”.

Skróty aplikacji:

| Skrót | Adres |
| --- | --- |
| Grafik na dziś | `/?view=mobile&day=today` |
| Historia zmian | `/?view=mobile&tab=changes` |

Wymuszenie widoku na komputerze: `?view=mobile` albo `?view=desktop`.

---

## 12. Testy i kontrola jakości

```bash
bun run lint     # tsc --noEmit — kontrola typów
bun run test     # testy domenowe (generator ICS, silnik zmian, format pliku, daty)
bun run build    # build frontendu + service worker
```

Testy domenowe (`src/__tests__/mobileDomain.test.ts`) sprawdzają m.in.:

* zgodność wygenerowanego pliku `.ics` z RFC 5545 — w tym limit 75 oktetów
  dla linii, unikalność identyfikatorów, poprawne `RRULE`, alarmy `VALARM`,
  zachowanie polskich znaków i escapowanie znaków specjalnych,
* wykrywanie zmian: dodanie, usunięcie, modyfikacja, brak reakcji na samą
  zmianę kolejności wpisów,
* zgodność wsteczna formatu: plik `1.0` otwiera się bez zmian,
* operacje na datach: początek tygodnia, numer tygodnia ISO, przekraczanie
  granic miesięcy, rozwijanie wpisu bez daty,
* zakres eksportu przy datach zapisanych w formacie `DD.MM.RRRR`,
* poprawną polską odmianę po liczebniku („1 nowa zmiana”, „3 nowe zmiany”, „7 nowych zmian”).

Poprawność pliku `.ics` dodatkowo sprawdzono zewnętrznym parserem (`ical.js`) —
odczytuje wszystkie wydarzenia, serie i alarmy bez błędów.

---

## 13. Dobre praktyki przy pracy z grafikiem

**Koordynator:**

1. Wpis jednorazowy (spotkanie, zastępstwo) twórz z przełącznikiem
   „Jednorazowy (konkretna data)” — wtedy pracownik zobaczy prawdziwą datę,
   a w kalendarzu powstanie pojedyncze wydarzenie, nie seria tygodniowa.
2. Ustaw „Grafik obowiązuje do”, żeby kalendarz na telefonie kończył się
   wraz z rokiem szkolnym.
3. Po każdej zmianie zapisz plik (`Plik → Zapisz zmiany`). To zapewnia pracownikom
   dziennik zmian oraz zwiększa licznik wersji.
4. Przed przekazaniem pliku wyeksportuj `Plik → Kalendarz (.ics)` — pracownik
   zaimportuje plik do kalendarza telefonu i otrzyma przypomnienia.
5. Sprawdź wygląd po stronie pracownika: `Plik → Podgląd mobilny`. Otwiera on
   widok telefonu w tym samym oknie, wypełniony **bieżącym stanem grafiku**,
   i niczego nie zapisuje w pamięci przeglądarki.

**Pracownik:**

1. Przy pierwszym uruchomieniu wgraj plik `.mspdion`.
2. Kolejne wersje wczytuj w `Ustawieniach → Wczytaj plik .mspdion`.
3. Zakładka „Grafik” pokazuje plan dnia na pionowej osi czasu. Zmiany widoczne są
   jako plakietka „Zmieniono” na karcie zajęcia — pełnej historii zmian
   pracownik nie otrzymuje.
4. Po zakończeniu pracy użyj `Ustawienia → Usuń grafik z tego urządzenia`.

---

## 14. Znane ograniczenia

* **Powiadomienia w tle** realizuje aplikacja kalendarza telefonu (alarmy z pliku
  `.ics`). Wbudowana wtyczka powiadomień Tauri nie umożliwia planowania
  powiadomień na przyszłość, więc powiadomienia aplikacji działają wyłącznie
  przy jej otwarciu. Pełne planowanie wymagałoby własnej wtyczki natywnej
  (`AlarmManager` na Androidzie, `UNUserNotificationCenter` na iOS).
* **Aplikacja nie sprawdza sama, czy plik się nowił** — nie ma serwera ani konta.
  Aktualizacja następuje przez ponowne wczytanie pliku.
* **Brak blokady ekranu PIN-em.** Grafik zawiera imiona dzieci, czyli dane
  wrażliwe. Warto rozważyć blokadę przed udostępnieniem telefonu pracownikowi
  (ustawienie systemowe) albo dodanie PIN-u w kolejnej wersji.
* **Tryb do odczytu.** Pracownik nie może poprawić grafiku bez kontaktu z koordynatorem.
* **Pełna historia zmian nie jest w aplikacji pracownika.** Zmiany widoczne są
  jako plakietka „Zmieniono” na karcie zajęcia oraz jako przycisk „Ostatnia
  zmiana” po rozwinięciu karty (kto i kiedy). Koordynator ma pełną listę zmian
  w wersji komputerowej (przycisk „Zmiany” na pasku).
* **Otwieranie pliku dotknięciem w menedżerze plików** nie jest obsłużone —
  wymaga własnego `intent-filter` i kodu w `MainActivity.kt`. Wczytywanie
  przyciskiem w aplikacji działa na obu platformach — patrz
  [sekcja 9a](#9a-otwieranie-pliku-mspdion-na-telefonie).
* **Udostępnianie pliku `.ics` na iOS** idzie przez Web Share API (`navigator.share`
  z obiektem `File`), który otwiera natywny arkusz udostępniania — w nim pracownik
  wybiera „Kalendarz”. Gdy Web Share jest niedostępne, aplikacja próbuje kolejno:
  zapis w katalogu aplikacji + otwarcie przez `opener`, a na końcu pobranie pliku.
  Błędy są pokazywane w całości (a nie jako ogólne „nie udało się”), żeby dało się
  diagnozować problem bez logowania.
* **Ścieżki z selektora plików na iOS** zwracane są jako adresy `file:///…`.
  Kod je normalizuje w komendzie Rust `write_file` (obcięcie schematu, dekodowanie
  `%XX`, utworzenie brakujących katalogów) — bez tego zapis kończył się `os error 2`.
* **Xcode 26/27 wymaga obejścia** przy budowaniu aplikacji iOS — patrz
  [sekcja 10](#10-ios--projekt-xcode). Na Xcode 15 i starszych nie jest potrzebne.
* **`funding: ["NFZ"]`** — wartości spoza bieżącej listy (`PFRON`, `DZIENNY`,
  `WWRD`, …) mapowane są przy wyświetlaniu (`NFZ → DZIENNY`), ale nie widać ich
  w aplikacji mobilnej, bo widok jest przeznaczony dla pracownika, nie dla
  koordynatora rozliczającego.
* **`institution: "DORW"`** — wartości spoza listy `Szkoła` / `Przedszkole` /
  `OWI` są przyjmowane i przechowywane, ale nie są dostępne w formularzu
  desktopowym. Warto rozszerzyć `INSTITUTION_OPTIONS` w `src/types.ts`.
