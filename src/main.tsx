import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { MobileApp } from './components/mobile/MobileApp.tsx';
import { isNativeMobile } from './utils/nativeBridge.ts';
import { isTauri } from './utils/tauriBridge.ts';
import './index.css';

/** Szerokość, poniżej której przeglądarka dostaje układ mobilny. */
const MOBILE_BREAKPOINT = 820;

function prefersMobileView(): boolean {
  const params = new URLSearchParams(window.location.search);

  // Jawne wymuszenie widoku — przydatne przy testowaniu na komputerze
  // i przy generowaniu zrzutów ekranu w przeglądarce.
  if (params.get('view') === 'mobile') return true;
  if (params.get('view') === 'desktop') return false;

  // Aplikacja natywna na telefonie zawsze pokazuje widok mobilny,
  // niezależnie od rozmiaru okna (np. na tablecie w orientacji poziomej).
  if (isNativeMobile()) return true;

  // Wersja PWA zainstalowana na telefonie: tryb standalone ma zwykle
  // szerokość ekranu telefonu, ale rozpoznajemy go też po viewport-fit.
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches === true;
  if (isStandalone && window.innerWidth <= 1024) return true;

  return window.innerWidth < MOBILE_BREAKPOINT;
}

/**
 * Punkt wejścia aplikacji.
 *
 * Ten sam kod obsługuje dwie wersje: edytor grafiku na komputerze (widok
 * desktopowy) oraz aplikację dla pracowników na telefonie (widok mobilny).
 * Wybór widoku jest automatyczny, ale można go wymusić parametrem ?view=.
 */
function Root() {
  const [isMobile, setIsMobile] = useState(prefersMobileView);

  useEffect(() => {
    const onResize = () => {
      // Na desktopie nie przełączamy widoku przy zmianie rozmiaru okna —
      // użytkownik może mieć obok okna z podglądem mobilnym. W PWA i aplikacji
      // natywnej zmiana orientacji musi przełączać układ.
      if (isNativeMobile()) {
        setIsMobile(true);
        return;
      }
      if (new URLSearchParams(window.location.search).has('view')) return;
      if (window.innerWidth < MOBILE_BREAKPOINT) setIsMobile(true);
    };

    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return isMobile ? <MobileApp /> : <App />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

// Service worker działa wyłącznie w wersji przeglądarkowej (PWA). W aplikacji
// natywnej Tauri pliki obsługuje wbudowany serwer aplikacji, a rejestracja
// SW zaburzałaby działanie natywnych mostków. W trybie deweloperskim
// service worker jest wyłączony w konfiguracji wtyczki vite-plugin-pwa.
if (!isTauri() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Nie udało się zarejestrować service workera:', error);
    });
  });
}
