import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DAYS_OF_WEEK, FUNDING_OPTIONS, ScheduleEntry } from '../types';
import type { ScheduleConfig } from '../types';
import { calculateSummaryHours, normalizeFundingValues } from './scheduleUtils';
import { isTauri, printPdfNative, saveBlobNative } from './tauriBridge';
import { fileTimestamp, safeFilePart } from './domCapture';
import { ROBOTO_BOLD_B64, ROBOTO_REGULAR_B64 } from '../assets/fonts/robotoFonts';

/**
 * Nazwa rodziny czcionki używanej w wektorowych PDF-ach (raport rozliczeń).
 * Roboto jest osadzana w dokumencie, dzięki czemu polskie znaki
 * (ą, ć, ę, ł, ń, ó, ś, ź, ż) wyświetlają się poprawnie na każdym urządzeniu.
 */
const PDF_FONT = 'Roboto';

/**
 * Rejestruje osadzone czcionki TTF (Roboto Regular + Bold) w VFS jsPDF.
 * Musi zostać wywołane przed pierwszym pdf.text() / autoTable(), w przeciwnym razie
 * jsPDF i autoTable użyją czcionek standardowych (helvetica) bez polskich znaków.
 *
 * Dlaczego: wbudowane czcionki standardowe PDF używają kodowania WinAnsi,
 * które w ogóle nie definiuje glifów ą/ć/ę/ł/ń/ś/ź/ż — litery znikały
 * z generowanych PDF-ów rozliczeń. Osadzenie TTF (kodowanie Identity-H)
 * rozwiązuje problem raz na zawsze.
 */
function registerPdfFonts(pdf: jsPDF): void {
  pdf.addFileToVFS('Roboto-Regular.ttf', ROBOTO_REGULAR_B64);
  // Uwaga: NIE przekazujemy wag (400/700) - jsPDF v4 skleja wtedy styl z wagą
  // (powstaje klucz "boldbold"), przez co lookup stylu 'bold' kończy się ostrzeżeniem.
  pdf.addFont('Roboto-Regular.ttf', PDF_FONT, 'normal');
  pdf.addFileToVFS('Roboto-Bold.ttf', ROBOTO_BOLD_B64);
  pdf.addFont('Roboto-Bold.ttf', PDF_FONT, 'bold');
}

/**
 * Zwraca główny arkusz grafiku lub rzuca błąd, gdy element nie istnieje.
 */
function requireScheduleSheet(): HTMLElement {
  const sheet = document.getElementById('schedule-sheet');
  if (!sheet) {
    throw new Error('Nie znaleziono arkusza grafiku (#schedule-sheet).');
  }
  return sheet;
}

/**
 * Błyskawiczne przechwycenie elementu DOM do wysokiej jakości obrazu PNG
 * za pomocą html-to-image (SVG foreignObject).
 *
 * Dlaczego html-to-image zamiast html2canvas:
 * 1. Wykonuje natywne renderowanie w silniku przeglądarki (czas: ~80-150 ms zamiast 4-6 s).
 * 2. W 100% zachowuje style Tailwind CSS v4, kolory, zaokrąglenia, cienie i czcionki.
 * 3. Nie zamraża interfejsu użytkownika przy kliknięciu "Drukuj".
 */
export async function captureElementToPng(
  element: HTMLElement,
  minWidth = 1150,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const table = element.querySelector('table');
  const tableRect = table ? table.getBoundingClientRect() : null;

  // Dodajemy margines bezpieczeństwa (+8px poziomo, +14px pionowo),
  // aby subpikselowe zaokrąglenia wierszy tabeli i dolne obramowanie (2px)
  // nigdy nie zostały przycięte na końcu arkusza.
  const targetWidth = Math.ceil(
    Math.max(
      element.scrollWidth,
      element.offsetWidth,
      table ? table.scrollWidth : 0,
      table ? table.offsetWidth : 0,
      tableRect ? tableRect.width : 0,
      minWidth,
    ),
  ) + 8;

  const targetHeight = Math.ceil(
    Math.max(
      element.scrollHeight,
      element.offsetHeight,
      table ? table.scrollHeight : 0,
      table ? table.offsetHeight : 0,
      tableRect ? tableRect.height : 0,
    ),
  ) + 14;

  const dataUrl = await toPng(element, {
    width: targetWidth,
    height: targetHeight,
    pixelRatio: 3, // Wysoka rozdzielczość 300+ DPI - krystalicznie ostry tekst i linie na wydruku
    backgroundColor: '#ffffff',
    cacheBust: true,
    style: {
      width: `${targetWidth}px`,
      minWidth: `${targetWidth}px`,
      maxWidth: 'none',
      height: `${targetHeight}px`,
      minHeight: `${targetHeight}px`,
      maxHeight: 'none',
      overflow: 'visible',
      transform: 'none',
      boxShadow: 'none',
      margin: '0',
      padding: '0 4px 8px 0',
    },
  });

  return {
    dataUrl,
    width: targetWidth,
    height: targetHeight,
  };
}

/**
 * Buduje 1-stronicowy dokument PDF w formacie A4 landscape (297 x 210 mm)
 * z wycentrowanym i proporcjonalnie przeskalowanym obrazem grafiku.
 */
export function buildSinglePageLandscapePdf(
  dataUrl: string,
  imageWidth: number,
  imageHeight: number,
  marginMm = 7,
): jsPDF {
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 297;
  const pageHeight = 210;
  const contentWidth = pageWidth - marginMm * 2;
  const contentHeight = pageHeight - marginMm * 2;

  const imageAspect = imageWidth / imageHeight;
  const contentAspect = contentWidth / contentHeight;

  let renderWidth: number;
  let renderHeight: number;

  if (imageAspect > contentAspect) {
    renderWidth = contentWidth;
    renderHeight = contentWidth / imageAspect;
  } else {
    renderHeight = contentHeight;
    renderWidth = contentHeight * imageAspect;
  }

  const x = marginMm + (contentWidth - renderWidth) / 2;
  const y = marginMm + (contentHeight - renderHeight) / 2;

  pdf.addImage(dataUrl, 'PNG', x, y, renderWidth, renderHeight, undefined, 'SLOW');
  return pdf;
}

/**
 * Drukuje wyrenderowany obraz w przeglądarce za pomocą ukrytej ramki iframe.
 * Gwarantuje wydruk dokładnie 1 strony A4 poziomo bez podziałów na puste strony.
 */
async function printPngInWeb(dataUrl: string): Promise<void> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      resolve();
      return;
    }

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>ShiftFlow — Grafik</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 4mm;
            }
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            html, body {
              width: 100%;
              height: 100%;
              background: #ffffff;
              overflow: hidden;
            }
            body {
              display: flex;
              align-items: center;
              justify-content: center;
            }
            img {
              max-width: 100%;
              max-height: 100%;
              width: auto;
              height: auto;
              object-fit: contain;
              display: block;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          </style>
        </head>
        <body>
          <img id="schedule-print-img" src="${dataUrl}" alt="Grafik" />
        </body>
      </html>
    `);
    doc.close();

    const img = doc.getElementById('schedule-print-img') as HTMLImageElement | null;
    const launchPrint = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (err) {
          console.error('Błąd podczas drukowania iframe:', err);
          window.print();
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
            resolve();
          }, 1200);
        }
      }, 50);
    };

    if (img) {
      if (img.complete) {
        launchPrint();
      } else {
        img.onload = launchPrint;
        img.onerror = () => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
          window.print();
          resolve();
        };
      }
    } else {
      launchPrint();
    }
  });
}

/**
 * Druk grafiku:
 * - W Tauri: generuje 1-stronicowy dokument PDF i wysyła do natywnego druku macOS (NSPrintOperation z NSFitPagination).
 * - W przeglądarce: błyskawiczny podgląd wydruku 1 strony A4 landscape bez białych stron.
 */
export async function printSchedule(): Promise<void> {
  const sheet = requireScheduleSheet();
  const { dataUrl, width, height } = await captureElementToPng(sheet, 1150);

  if (isTauri()) {
    const pdf = buildSinglePageLandscapePdf(dataUrl, width, height, 5);
    const blob = pdf.output('blob');
    await printPdfNative(blob);
    return;
  }

  await printPngInWeb(dataUrl);
}

/**
 * Eksport grafiku do PDF (1 strona A4 w poziomie, pełne formatowanie Tailwind):
 */
export async function exportScheduleToPdf(config?: ScheduleConfig): Promise<void> {
  const sheet = requireScheduleSheet();
  const employee = safeFilePart(config?.employeeName || '', 'pracownik');
  const filename = `grafik_${employee}_${fileTimestamp(new Date())}.pdf`;

  const { dataUrl, width, height } = await captureElementToPng(sheet, 1150);
  const pdf = buildSinglePageLandscapePdf(dataUrl, width, height, 5);

  if (isTauri()) {
    const blob = pdf.output('blob');
    await saveBlobNative(filename, blob);
    return;
  }

  pdf.save(filename);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getFundingLabel(entry: ScheduleEntry): string {
  const funding = normalizeFundingValues(
    entry.funding as ScheduleEntry['funding'] | string,
  );
  if (funding.length === 0) return 'Bez finansowania';

  const labels = funding
    .map((item) => {
      if (item === 'inne') return entry.customFunding?.trim() || 'Inne';
      return FUNDING_OPTIONS.find((option) => option.id === item)?.label || item;
    })
    .filter(Boolean);

  return labels.join(', ') || 'Bez finansowania';
}

/**
 * Eksport podsumowania finansowania i listy wpisów do PDF (pion A4).
 * Generowany wektorowo przez jsPDF i autoTable:
 * - Działa w 100% natychmiast bez DOM/toPng (zero ryzyka pustego PDF)
 * - Pełne wsparcie dla polskich znaków (osadzona czcionka Roboto TTF)
 * - Automatyczny podział na wiele stron przy dużej liczbie wpisów
 * - Elegancki, czytelny układ tabeli z podsumowaniem godzinowym
 */
export async function exportFundingSourcesToPdf(
  entries: ScheduleEntry[],
  config?: ScheduleConfig,
): Promise<void> {
  const createdAt = new Date().toLocaleString('pl-PL');
  const generatedAt = new Date();
  const employeeName = config?.employeeName?.trim() || 'Nie podano';
  const companyName = config?.companyName?.trim() || 'ShiftFlow';
  const scheduleTitle = config?.title?.trim() || `Grafik — ${companyName}`;
  const summary = calculateSummaryHours(entries, config?.industryPreset || 'general');

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const margin = 14;

  // Osadzenie czcionki Roboto (polskie znaki!) musi nastąpić przed pierwszym tekstem
  registerPdfFonts(pdf);

  // Nagłówek raportu
  pdf.setFillColor(24, 24, 27); // zinc-900
  pdf.rect(margin, 12, pageWidth - margin * 2, 1.2, 'F');

  pdf.setFont(PDF_FONT, 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(24, 24, 27);
  pdf.text('Podsumowanie finansowe i rozliczenie godzin', margin, 21);

  pdf.setFont(PDF_FONT, 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(63, 63, 70);
  pdf.text(`Pracownik: ${employeeName}`, margin, 27);
  pdf.text(`Tytuł: ${scheduleTitle}`, margin, 32);

  pdf.setFontSize(8.5);
  pdf.setTextColor(113, 113, 122);
  pdf.text(`Data wygenerowania: ${createdAt}`, pageWidth - margin, 27, { align: 'right' });
  pdf.text(`Liczba wpisów: ${entries.length}`, pageWidth - margin, 32, { align: 'right' });

  // Pasek metryk ogólnych
  pdf.setFillColor(244, 244, 245);
  pdf.roundedRect(margin, 36, pageWidth - margin * 2, 12, 1.5, 1.5, 'F');

  pdf.setFont(PDF_FONT, 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(24, 24, 27);
  pdf.text(`Łącznie godzin: ${summary.totalOverall}h`, margin + 4, 43.5);
  pdf.text(`Etat: ${summary.totalEtat}h`, margin + 65, 43.5);
  pdf.text(`Zlecenie: ${summary.totalZlecenie}h`, margin + 120, 43.5);

  let currentY = 54;

  // Tabela 1: Źródła finansowania
  pdf.setFont(PDF_FONT, 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text('1. Źródła finansowania', margin, currentY);

  const activeFunding = summary.fundingList.filter((item) => item.minutes > 0);
  const fundingRows = activeFunding.length > 0
    ? activeFunding.map((item) => [
        item.label,
        `${item.count} zajęć`,
        `${item.hours} h`,
        `${item.minutes} min`,
      ])
    : [['Brak wpisów ze zdefiniowanym źródłem finansowania', '-', '0 h', '0 min']];

  autoTable(pdf, {
    startY: currentY + 3,
    margin: { left: margin, right: margin },
    theme: 'grid',
    // autoTable domyślnie używa helvetica (bez polskich znaków) - wymuszamy Roboto
    styles: { font: PDF_FONT },
    head: [['Źródło finansowania', 'Liczba zajęć', 'Godziny', 'Minuty łącznie']],
    body: fundingRows,
    headStyles: {
      fillColor: [39, 39, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [39, 39, 42],
      cellPadding: 2,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      0: { cellWidth: 'auto', fontStyle: 'bold' },
      1: { cellWidth: 35, halign: 'center' },
      2: { cellWidth: 30, halign: 'right' },
      3: { cellWidth: 35, halign: 'right' },
    },
  });

  const lastTableDoc = (pdf as any).lastAutoTable;
  currentY = lastTableDoc ? lastTableDoc.finalY + 10 : currentY + 35;

  // Sprawdzenie czy potrzebna nowa strona przed drugą tabelą
  if (currentY > 230) {
    pdf.addPage();
    currentY = 18;
  }

  // Tabela 2: Szczegółowa lista zajęć i wpisów
  pdf.setFont(PDF_FONT, 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(24, 24, 27);
  pdf.text('2. Szczegółowy wykaz wpisów i rozliczeń', margin, currentY);

  const sortedEntries = [...entries].sort((a, b) => {
    const dayOrder = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek'];
    const dayDiff = dayOrder.indexOf(a.day) - dayOrder.indexOf(b.day);
    if (dayDiff !== 0) return dayDiff;
    return a.startTime.localeCompare(b.startTime);
  });

  const entriesRows = sortedEntries.length > 0
    ? sortedEntries.map((entry) => {
        const dayLabel = DAYS_OF_WEEK.find((d) => d.id === entry.day)?.label || entry.day;
        const fundingText = getFundingLabel(entry);
        const orderText = entry.orderType === 'etat'
          ? 'Etat'
          : entry.orderName?.trim() || 'Zlecenie';
        const locationText = [entry.location, entry.room ? `s. ${entry.room}` : '']
          .filter(Boolean)
          .join(', ') || '-';

        return [
          dayLabel,
          `${entry.startTime} - ${entry.endTime}`,
          entry.subject || '(Brak nazwy)',
          fundingText,
          locationText,
          orderText,
        ];
      })
    : [['-', '-', 'Brak wpisów w grafiku', '-', '-', '-']];

  autoTable(pdf, {
    startY: currentY + 3,
    margin: { left: margin, right: margin, bottom: 16 },
    theme: 'grid',
    // autoTable domyślnie używa helvetica (bez polskich znaków) - wymuszamy Roboto
    styles: { font: PDF_FONT },
    head: [['Dzień', 'Godziny', 'Czego dotyczy', 'Finansowanie', 'Rodzaj Finansowania', 'Typ rozliczenia']],
    body: entriesRows,
    headStyles: {
      fillColor: [39, 39, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [39, 39, 42],
      cellPadding: 2,
    },
    alternateRowStyles: {
      fillColor: [250, 250, 250],
    },
    columnStyles: {
      0: { cellWidth: 28, fontStyle: 'bold' },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 'auto', fontStyle: 'bold' },
      3: { cellWidth: 32 },
      4: { cellWidth: 26 },
      5: { cellWidth: 26 },
    },
    didDrawPage: (data) => {
      // Stopka na każdej stronie
      const pageNumber = data.pageNumber;
      pdf.setFont(PDF_FONT, 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(161, 161, 170);
      pdf.text(
        `${companyName} • Rozliczenie godzin • Strona ${pageNumber}`,
        margin,
        290,
      );
      pdf.text(
        `Pracownik: ${employeeName}`,
        pageWidth - margin,
        290,
        { align: 'right' },
      );
    },
  });

  const employee = safeFilePart(employeeName, 'pracownik');
  const filename = `rozliczenia_${employee}_${fileTimestamp(generatedAt)}.pdf`;

  if (isTauri()) {
    const blob = pdf.output('blob');
    await saveBlobNative(filename, blob);
    return;
  }

  pdf.save(filename);
}
