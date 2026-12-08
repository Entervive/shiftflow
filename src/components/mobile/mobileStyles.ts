/** Styl dla rodzaju zmiany z dziennika zmian. */
export const CHANGE_KIND_STYLES = {
  added: { label: 'Dodano', chip: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: '+' },
  removed: { label: 'Usunięto', chip: 'bg-rose-100 text-rose-800 border-rose-200', icon: '−' },
  modified: { label: 'Zmieniono', chip: 'bg-amber-100 text-amber-800 border-amber-200', icon: '±' },
} as const;

/**
 * Tokeny design systemu aplikacji mobilnej.
 *
 * Akcent to szmaragdowy (`emerald`) — używany wyłącznie dla stanów aktywnych,
 * trwających zajęć i wybranego dnia. Wszystko inne jest neutralne, dzięki
 * czemu jedyny „kolorowy” element na ekranie to zawsze to, co pracownik
 * powinien zauważyć w pierwszej kolejności.
 */
export const ACCENT = {
  /** Tło wypełnione akcentem — pasek wybranego dnia, przełącznik „włączony”. */
  solid: 'bg-emerald-600',
  /** Delikatne tło akcentowe — plakietki, podświetlenie aktywnego dnia. */
  soft: 'bg-emerald-50',
  /** Tekst na jasnym tle akcentowym. */
  text: 'text-emerald-700',
  /** Krawędź/cienie w kolorze akcentu. */
  edge: 'border-emerald-200',
} as const;

/** Jednolite zaokrąglenia — spójne między kartami, kafelkami i przyciskami. */
export const RADIUS = {
  card: 'rounded-2xl',
  control: 'rounded-xl',
  pill: 'rounded-full',
} as const;

/**
 * Cienie: bardzo miękkie, „nadmiarowe" (Material 3 / iOS). Karty są lekkie
 * unoszące się nad tłem, a nie obramowane grubą ramką.
 */
export const ELEVATION = {
  card: 'shadow-[0_1px_2px_rgba(24,24,27,0.04),0_8px_24px_-12px_rgba(24,24,27,0.18)]',
  raised: 'shadow-[0_2px_4px_rgba(24,24,27,0.05),0_12px_32px_-16px_rgba(24,24,27,0.25)]',
  accent: 'shadow-[0_1px_2px_rgba(5,150,105,0.18),0_10px_28px_-14px_rgba(5,150,105,0.55)]',
  bar: 'shadow-[0_-1px_0_rgba(24,24,27,0.06),0_-12px_32px_-20px_rgba(24,24,27,0.35)]',
} as const;

/** Klasy wspólne dla przycisków — spójne w całej aplikacji mobilnej. */
export const BUTTON_PRIMARY =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-3.5 text-sm font-bold text-white transition-all active:scale-[0.985] active:bg-zinc-800 disabled:opacity-40';

export const BUTTON_SECONDARY =
  'flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3.5 text-sm font-semibold text-zinc-800 transition-all active:scale-[0.985] active:bg-zinc-50 disabled:opacity-40';

/** Przycisk „duży" — wariant akcentowy (główne działanie na kartach). */
export const BUTTON_ACCENT =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white transition-all active:scale-[0.985] active:bg-emerald-700 disabled:opacity-40';

/** Karta grupująca ustawień — iOS-style grupa z miękkim cieniem. */
export const CARD_SECTION = 'rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.04),0_8px_24px_-14px_rgba(24,24,27,0.16)]';

/**
 * Przełącznik (iOS-style switch) w dwóch wariantach kolorystycznych.
 * Zwraca klasy dla kontenera — input pozostaje `peer sr-only`.
 */

/** Wspólne ustawienia „bezpiecznej przestrzeni" dla urządzeń mobilnych.
 * `viewport-fit=cover` + env() są konieczne na telefonach z notched/cutout. */
export const SAFE_AREA_TOP = 'pt-[env(safe-area-inset-top)]';
export const SAFE_AREA_BOTTOM = 'pb-[env(safe-area-inset-bottom)]';

/**
 * Poprawna polska odmiana rzeczownika po liczebniku.
 * Zwraca samą formę rzeczownika, więc wywołanie wygląda naturalnie:
 * `${count} ${pluralPolish(count, 'wersja', 'wersje', 'wersji')}`.
 *
 * Reguła: 1 → forma pojedyncza, 2–4 (bez 12–14) → forma „dwie", 5+ → dopełniacz.
 * Bez tego tekst typu „1 nowych zmian" wygląda jak niedokończony.
 */
export function pluralPolish(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const value = Math.abs(count);
  if (value === 1) return one;

  const lastDigit = value % 10;
  const lastTwoDigits = value % 100;

  // 12, 13, 14 zawsze przyjmują formę wielokrotną ("12 zmian", nie "12 zmiany").
  const usesFew = lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14);

  return usesFew ? few : many;
}

/** "1 zmiana", "2 zmiany", "5 zmian" — liczba wraz z odmienionym rzeczownikiem. */
export function pluralWithCount(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  return `${count} ${pluralPolish(count, one, few, many)}`;
}
