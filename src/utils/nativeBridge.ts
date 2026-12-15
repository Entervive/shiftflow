/**
 * Mostek do natywnych możliwości urządzenia (Android / iOS).
 *
 * Każda funkcja sprawdza dostępność API i w razie jego braku zwraca wynik
 * neutralny zamiast rzucać wyjątek. Dzięki temu ten sam kod obsługuje
 * aplikację natywną (Tauri mobile), wersję PWA w przeglądarce i wersję
 * desktopową — a `tsc --noEmit` przechodzi bez dodatkowych typów zastępczych.
 */
import { isTauri } from './tauriBridge';

export type PlatformName = 'android' | 'ios' | 'macos' | 'windows' | 'linux' | 'web';

/**
 * Wykrywa system operacyjny wyłącznie po User-Agent.
 * Wersja synchroniczna — wystarcza do wyboru układu interfejsu.
 */
export function getPlatform(): PlatformName {
  if (typeof window === 'undefined') return 'web';

  const userAgent = navigator.userAgent || '';
  if (/android/i.test(userAgent)) return 'android';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';

  // iPadOS zgłasza User-Agent MacIntela; różni go obecność ekranu dotykowego.
  if (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1) return 'ios';

  if (/Mac OS X|Macintosh/i.test(userAgent)) return 'macos';
  if (/Windows/i.test(userAgent)) return 'windows';
  if (/Linux/i.test(userAgent)) return 'linux';

  return 'web';
}

/**
 * Dokładne rozpoznanie platformy w aplikacji natywnej.
 * Konsultuje wtyczkę `os` Tauri, która zna system niezależnie od User-Agent
 * (ważne dla desktopu z emulacją mobilną i dla testów w przeglądarce).
 */
export async function getPlatformAsync(): Promise<PlatformName> {
  if (isTauri()) {
    try {
      const os = await import('@tauri-apps/plugin-os');
      const type = os.type();
      if (type === 'android') return 'android';
      if (type === 'ios') return 'ios';
      if (type === 'macos') return 'macos';
      if (type === 'windows') return 'windows';
      if (type === 'linux') return 'linux';
    } catch {
      // Wtyczka `os` nie jest zainstalowana — cofamy się do User-Agent.
    }
  }
  return getPlatform();
}

/** Czy aplikacja działa na telefonie lub tablecie (natywnie albo jako PWA). */
export function isMobileRuntime(): boolean {
  const platform = getPlatform();
  if (platform === 'android' || platform === 'ios') return true;

  // PWA zainstalowana na telefonie: brak natywnego Tauri, ale ekran jest wąski.
  return !isTauri() && typeof window !== 'undefined'
    && window.matchMedia?.('(max-width: 820px)').matches === true;
}

/** Czy środowisko to natywna aplikacja mobilna Tauri. */
export function isNativeMobile(): boolean {
  const platform = getPlatform();
  return isTauri() && (platform === 'android' || platform === 'ios');
}

/** Ścieżka katalogu na pliki tymczasowe aplikacji albo null w przeglądarce. */
async function getCacheDir(): Promise<string | null> {
  try {
    const { appLocalDataDir, cacheDir } = await import('@tauri-apps/api/path');
    // Preferujemy katalog danych aplikacji — plik udostępniany musi przeżyć
    // chwilowe wyczyszczenie cache, zanim użytkownik wybierze aplikację docelową.
    try {
      return await appLocalDataDir();
    } catch {
      return await cacheDir();
    }
  } catch {
    return null;
  }
}

/** Łączy ścieżkę katalogu z nazwą pliku, poprawnie obsługując separator systemowy. */
function joinPath(dir: string, filename: string): string {
  const separator = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
  return dir.endsWith(separator) ? `${dir}${filename}` : `${dir}${separator}${filename}`;
}

/**
 * Udostępnia plik tekstowy przez natywny arkusz udostępniania.
 *
 * Kolejność prób jest celowa:
 *  1. **Web Share API z plikiem** — na iOS otwiera natywny arkusz
 *     (`UIActivityViewController`), w którym pracownik wybiera „Kalendarz”
 *     albo „Zapisz do plików”. To jedyna metoda, która na iOS prowadzi
 *     bezpośrednio do importu pliku `.ics` do kalendarza.
 *  2. **Zapis do katalogu aplikacji + `opener`** — gdy Web Share nie jest
 *     dostępne (Android w części wersji, przeglądarki bez obsługi plików).
 *  3. **Pobranie pliku** — w przeglądarce i w PWA.
 *
 * Zwraca `true`, gdy udało się pokazać plik użytkownikowi w jakikolwiek sposób.
 */
export async function shareTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain',
): Promise<boolean> {
  // 1. Web Share API z plikiem.
  try {
    const file = new File([content], filename, { type: mimeType });
    const navigatorWithShare = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    if (
      typeof navigator.share === 'function' &&
      typeof navigatorWithShare.canShare === 'function' &&
      navigatorWithShare.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title: filename });
      return true;
    }
  } catch (error) {
    // Użytkownik mógł anulować arkusz — wtedy nie próbujemy niczego innego.
    if (error instanceof DOMException && error.name === 'AbortError') {
      console.info('Udostępnianie anulowane przez użytkownika.');
      return false;
    }
    console.warn('Web Share API niedostępne:', error);
  }

  // 2. Zapis w pamięci aplikacji + otwarcie w systemie.
  if (isTauri()) {
    const dir = await getCacheDir();
    if (dir) {
      try {
        const { writeTextFile } = await import('@tauri-apps/plugin-fs');
        const fullPath = joinPath(dir, filename);
        await writeTextFile(fullPath, content);
        return await openWithSystem(fullPath);
      } catch (error) {
        console.warn('Nie udało się udostępnić pliku natywnie:', error);
      }
    }
  }

  // 3. Pobranie pliku (przeglądarka / PWA).
  return downloadTextFile(filename, content, mimeType);
}

/** Zapisuje plik do pamięci aplikacji i zwraca jego ścieżkę. */
async function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): Promise<boolean> {
  try {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Drobnostka: revokujemy URL dopiero po ticku, bo w Safari natychmiastowa
    // rewolucja przerwała pobieranie.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (error) {
    console.warn('Nie udało się pobrać pliku:', error);
    return false;
  }
}

/** Otwiera ścieżkę pliku aplikacją systemową (opener plugin). */
async function openWithSystem(path: string): Promise<boolean> {
  try {
    const { openPath } = await import('@tauri-apps/plugin-opener');
    await openPath(path);
    return true;
  } catch (error) {
    console.warn('Nie udało się otworzyć pliku w systemie:', error);
    return false;
  }
}

/**
 * Zapisuje plik w lokalnym katalogu aplikacji i zwraca jego ścieżkę.
 * Używane do trwałego importu pliku .mspdion na urządzeniu.
 */
export async function writeLocalFile(filename: string, content: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const dir = await getCacheDir();
    if (!dir) return null;
    const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs');
    if (!(await exists(dir))) await mkdir(dir, { recursive: true });
    const fullPath = joinPath(dir, filename);
    await writeTextFile(fullPath, content);
    return fullPath;
  } catch (error) {
    console.warn('Nie udało się zapisać pliku lokalnie:', error);
    return null;
  }
}

/**
 * Filtry selektora plików dla Androida i iOS.
 *
 * Rozszerzenie `.mspdion` nie ma zarejestrowanego typu MIME ani UTI, więc
 * filtrowanie po nim nie działa na żadnej z tych platform:
 *
 *  * Android — `ACTION_OPEN_DOCUMENT` przyjmuje wyłącznie typy MIME, a
 *    nieznane rozszerzenie jest odrzucane. Plik w ogóle nie pojawia się na liście.
 *  * iOS — wtyczka tworzy `UTType(filenameExtension: "mspdion")`, czyli typ
 *    dynamiczny pasujący tylko do plików sklasyfikowanych dokładnie tak przez
 *    system. Plik pobrany z iCloud Drive jest typowany jako `public.json`
 *    (na podstawie zawartości), więc filtr go ukrywa.
 *
 * Dlatego na telefonach pokazujemy szeroki zestaw typów — plik jest plikiem JSON,
 * a po wyboru rozszerzenie sprawdzamy sami (`isScheduleFileName`). Na komputerze
 * filtrujemy po rozszerzeniach, bo natywny dialog je obsługuje poprawnie.
 */
export async function getMobileFileFilters(): Promise<
  { name: string; extensions: string[] }[]
> {
  const platform = await getPlatformAsync();

  if (platform === 'ios') {
    // `public.json` — pliki JSON rozpoznane przez system (iCloud Drive, Mail).
    // `public.data` — wszystko inne, na wypadek nietypowego typowania pliku.
    return [
      { name: 'Grafik ShiftFlow', extensions: ['public.json', 'public.data'] },
    ];
  }

  // Android: gwiazdka to jedyny sposób, by pokazać plik o nieznanym typie MIME.
  return [{ name: 'Grafik ShiftFlow', extensions: ['*/*'] }];
}

/** Czy nazwa pliku wygląda na plik grafiku ShiftFlow (lub starszy .mspdion). */
export function isScheduleFileName(name: string): boolean {
  return /\.(shiftflow|grafik|mspdion|json)$/i.test(name);
}

/** Dopuszczalne typy atrybutu `accept` — na telefonach celowo permissive. */
export function getFileInputAccept(mobile: boolean): string {
  return mobile ? '*/*' : '.shiftflow,.grafik,.mspdion,.json,application/json';
}

/* -------------------------------------------------------------------------- */
/*  Powiadomienia                                                              */
/* -------------------------------------------------------------------------- */

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

/** Sprawdza, czy aplikacja może wyświetlać powiadomienia. */
export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    if (isTauri()) {
      const plugin = await import('@tauri-apps/plugin-notification');
      const granted = await plugin.isPermissionGranted();
      return granted ? 'granted' : 'default';
    }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'default';
  } catch {
    // Wtyczka nieobecna w kompilacji webowej — próbujemy samego Web API.
    return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  }
}

/** Prosi użytkownika o zgodę na powiadomienia. */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    if (isTauri()) {
      const plugin = await import('@tauri-apps/plugin-notification');
      const result = await plugin.requestPermission();
      return (result as NotificationPermissionState) || 'default';
    }
    const result = await Notification.requestPermission();
    return result as NotificationPermissionState;
  } catch (error) {
    console.warn('Nie udało się poprosić o uprawnienia do powiadomień:', error);
    return 'denied';
  }
}

export interface LocalNotificationInput {
  title: string;
  body: string;
  /** Identyfikator — pozwala nadpisać wcześniejsze powiadomienie o tej samej zmianie. */
  id: string;
}

/**
 * Zamienia identyfikator tekstowy na liczbę z zakresu 1..2^31-1.
 * Wtyczka powiadomień Tauri oczekuje typu `number`, a jednocześnie wartość
 * musi być stabilna między uruchomieniami, żeby powiadomienie się nadpisywało,
 * a nie mnożyło. Prosty hash FNV-1a zapewnia oba warunki.
 */
function hashToNumericId(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 2147483647 || 1;
}

/**
 * Wyświetla powiadomienie natychmiast.
 * Służy do przypomnień w trakcie pracy z aplikacją; powiadomienia o rozpoczęciu
 * zajęć "w tle" realizuje kalendarz urządzenia (alarmy VALARM z pliku .ics),
 * bo wtyczka powiadomień Tauri nie umożliwia planowania w czasie.
 */
export async function sendLocalNotification(input: LocalNotificationInput): Promise<boolean> {
  try {
    if (isTauri()) {
      const plugin = await import('@tauri-apps/plugin-notification');
      const granted = await plugin.isPermissionGranted();
      if (!granted) return false;
      // Identyfikator podajemy liczbowo — wtyczka Tauri używa go jako
      // klucza nadpisywania powiadomień na Androidzie i iOS.
      const numericId = hashToNumericId(input.id);
      await plugin.sendNotification({
        title: input.title,
        body: input.body,
        id: numericId,
      });
      return true;
    }

    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return false;
    }
    new Notification(input.title, { body: input.body, tag: input.id });
    return true;
  } catch (error) {
    console.warn('Nie udało się wysłać powiadomienia:', error);
    return false;
  }
}
