/**
 * Pomocnicze funkcje dla eksportów plików (PDF / Excel).
 */

/** Bezpieczna nazwa pliku (bez polskich znaków i znaków specjalnych). */
export function safeFilePart(value: string, fallback: string): string {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return normalized || fallback;
}

/** Znak czasu dla nazw plików, np. 2026-09-18_12-30-45. */
export function fileTimestamp(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

/** Czeka na zakończenie cyklu layoutu i odrysowania przeglądarki. */
export function waitForLayout(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 30);
    });
  });
}
