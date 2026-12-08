import React, { useEffect, useRef } from "react";
import { CalendarRange, Settings } from "lucide-react";
import { SAFE_AREA_BOTTOM } from "./mobileStyles";

export type MobileTabKey = "schedule" | "settings";

interface MobileTabBarProps {
  activeTab: MobileTabKey;
  onChangeTab: (tab: MobileTabKey) => void;
}

const TABS: { key: MobileTabKey; label: string; icon: React.ReactNode }[] = [
  { key: "schedule", label: "Grafik", icon: <CalendarRange className="h-[18px] w-[18px]" /> },
  { key: "settings", label: "Ustawienia", icon: <Settings className="h-[18px] w-[18px]" /> },
];

/**
 * Nazwa zmiennej CSS, pod którą pasek publikuje swoją wysokość.
 * Dzięki temu treść strony dostaje zapas dolny dokładnie równy paskowi,
 * niezależnie od bezpiecznego obszaru iOS czy rozmiaru czcionki systemowej.
 */
export const TAB_BAR_HEIGHT_VAR = "--mobile-tabbar-h";

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  activeTab,
  onChangeTab,
}) => {
  const navRef = useRef<HTMLElement>(null);

  // Wysokość paska zmienia się wraz z bezpiecznym obszarem urządzenia,
  // dlatego mierzymy ją i aktualizujemy zmienną po każdej zmianie rozmiaru.
  useEffect(() => {
    const node = navRef.current;
    if (!node) return;

    const publish = () => {
      const height = node.getBoundingClientRect().height;
      if (height > 0) {
        document.documentElement.style.setProperty(
          TAB_BAR_HEIGHT_VAR,
          `${Math.ceil(height)}px`,
        );
      }
    };

    publish();

    const observer = new ResizeObserver(publish);
    observer.observe(node);
    window.addEventListener("resize", publish);
    window.addEventListener("orientationchange", publish);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", publish);
      window.removeEventListener("orientationchange", publish);
    };
  }, []);

  return (
    <nav
      ref={navRef}
      id="mobile-tab-bar"
      aria-label="Nawigacja główna"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/70 bg-white/80 backdrop-blur-xl ${SAFE_AREA_BOTTOM}`}
    >
      <div className="mx-auto flex max-w-lg gap-1 px-2 pt-1.5">
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChangeTab(tab.key)}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-bold transition-colors duration-200 ${
                isActive ? "bg-emerald-50 text-emerald-700" : "text-zinc-400"
              }`}
            >
              {isActive ? (
                <span className="flex h-7 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-[0_2px_8px_-2px_rgba(5,150,105,0.6)]">
                  {tab.icon}
                </span>
              ) : (
                <span className="flex h-7 w-12 items-center justify-center">{tab.icon}</span>
              )}
              {tab.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
};