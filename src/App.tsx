import React, { useState, useEffect, useCallback } from "react";
import { HeaderBar } from "./components/HeaderBar";
import { ScheduleGrid } from "./components/ScheduleGrid";
import { CreatorDashboard } from "./components/CreatorDashboard";
import { AddEntryModal } from "./components/AddEntryModal";
import { ConfigModal } from "./components/ConfigModal";
import { UndoToast } from "./components/UndoToast";
import {
  DayOfWeek,
  RevisionAction,
  ScheduleConfig,
  ScheduleEntry,
  ScheduleRevision,
  UndoAction,
} from "./types";
import {
  INITIAL_CONFIG,
  INITIAL_ENTRIES,
  SAMPLE_WOKRO_ENTRY,
} from "./utils/scheduleUtils";
import {
  createScheduleContent,
  exportToScheduleFile,
  parseScheduleFile,
  saveScheduleContent,
} from "./utils/scheduleFormat";
import {
  exportFundingSourcesToPdf,
  printSchedule,
  exportScheduleToPdf,
} from "./utils/pdfExporter";
import { exportScheduleToIcs } from "./utils/calendarIcs";
import { buildRevisionFromDiff } from "./utils/changeLog";
import {
  isTauri,
  readFileNative,
  saveFileDirectNative,
  saveFileWithDialogNative,
} from "./utils/tauriBridge";
import { ImportModal } from "./components/ImportModal";
import { StartupScreen, WorkspaceFile } from "./components/StartupScreen";
import { RodoInfoModal } from "./components/RodoInfoModal";
import { MobileApp } from "./components/mobile/MobileApp";
import { MobilePreviewFrame } from "./components/mobile/MobilePreviewFrame";
import { AlertTriangle, CheckCircle2, UserRound, X } from "lucide-react";

export default function App() {
  const [showStartup, setShowStartup] = useState(
    () => sessionStorage.getItem("shiftflow_workspace_open") !== "true",
  );
  const [readOnly, setReadOnly] = useState(false);
  // Funkcje AI (skaner obrazu) są na ten moment wyłączone — backend AI zostanie
  // zastąpiony lokalnym modelem. Dopóki nie zostanie wdrożony, ukrywamy UI skanera.
  // Load state from localStorage or initial defaults
  const [config, setConfig] = useState<ScheduleConfig>(() => {
    try {
      const saved = localStorage.getItem("schedule_config");
      return saved ? JSON.parse(saved) : INITIAL_CONFIG;
    } catch {
      return INITIAL_CONFIG;
    }
  });

  const [entries, setEntries] = useState<ScheduleEntry[]>(() => {
    try {
      const saved = localStorage.getItem("schedule_entries");
      return saved ? JSON.parse(saved) : INITIAL_ENTRIES;
    } catch {
      return INITIAL_ENTRIES;
    }
  });

  // Undo history
  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  const [lastUndoAction, setLastUndoAction] = useState<UndoAction | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [showCoordinatorPanel, setShowCoordinatorPanel] = useState(false);
  const [showChangeLog, setShowChangeLog] = useState(false);
  const [isRodoModalOpen, setIsRodoModalOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  // Czy po powrocie z widoku głównego pokazać ekran startowy w widoku folderu
  // (z listą plików), zamiast w domyślnym widoku "Start".
  const [backToFolder, setBackToFolder] = useState(false);
  // Czy istnieje zapisany wcześniej folder grafików, aby móc do niego wrócić.
  const hasFolderFiles = (() => {
    try {
      return !!sessionStorage.getItem("shiftflow_folder_files");
    } catch {
      return false;
    }
  })();

  // Pre-fill state for adding or editing
  const [slotToPreFill, setSlotToPreFill] = useState<{
    day: DayOfWeek;
    startTime: string;
  } | null>(null);
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null);
  const [workspaceFileName, setWorkspaceFileName] = useState<string | null>(
    null,
  );
  const [workspaceFileHandle, setWorkspaceFileHandle] =
    useState<FileSystemFileHandle | null>(null);
  const [workspaceFilePath, setWorkspaceFilePath] = useState<string | null>(
    null,
  );
  const [revisionHistory, setRevisionHistory] = useState<ScheduleRevision[]>([]);

  // Stan zapisu i tożsamości edytującego użytkownika
  const [saveToast, setSaveToast] = useState<{
    message: string;
    isError?: boolean;
  } | null>(null);
  const [currentAuthor, setCurrentAuthor] = useState<string>(
    () =>
      localStorage.getItem("shiftflow_user_name") ||
      localStorage.getItem("mspdion_user_name") ||
      "",
  );
  const [isAuthorModalOpen, setIsAuthorModalOpen] = useState(false);
  const [authorInput, setAuthorInput] = useState("");
  // Podgląd widoku pracownika wewnątrz okna aplikacji na komputerze.
  const [showMobilePreview, setShowMobilePreview] = useState(false);

  const showSaveToast = useCallback((message: string, isError = false) => {
    setSaveToast({ message, isError });
    setTimeout(() => {
      setSaveToast((current) =>
        current?.message === message ? null : current,
      );
    }, 4000);
  }, []);

  /** Autor wpisujący zmiany — z localStorage, bo to on podpisuje plik grafiku. */
  const getAuthor = () =>
    localStorage.getItem("shiftflow_user_name") ||
    localStorage.getItem("mspdion_user_name") ||
    currentAuthor ||
    "Nie podano";

  const appendChangeLog = (
    action: RevisionAction,
    summary: string,
    details?: string,
  ) => {
    const entry: ScheduleRevision = {
      id: `revision-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: getAuthor(),
      timestamp: new Date().toISOString(),
      action,
      summary,
      details,
      entryCount: entries.length,
    };
    setRevisionHistory((previous) => [...previous, entry].slice(-100));
  };

  /**
   * Zapisuje rewizję wyliczoną jako różnica między wpisami przed i po zmianie.
   * To jest źródło danych dla zakładki „Zmiany” w aplikacji mobilnej, dlatego
   * zamiast samego opisu tekstowego zapisujemy strukturalne różnice pól.
   */
  const recordEntryRevision = (
    action: RevisionAction,
    entriesBefore: ScheduleEntry[],
    entriesAfter: ScheduleEntry[],
    extraDetails?: string,
  ) => {
    const revision = buildRevisionFromDiff({
      author: getAuthor(),
      action,
      entriesBefore,
      entriesAfter,
      extraDetails,
    });
    if (!revision) return;
    setRevisionHistory((previous) => [...previous, revision].slice(-100));
  };

  const openWorkspace = (userName: string) => {
    if (userName.trim()) {
      localStorage.setItem("shiftflow_user_name", userName.trim());
      setCurrentAuthor(userName.trim());
    } else {
      const stored =
        localStorage.getItem("shiftflow_user_name") ||
        localStorage.getItem("mspdion_user_name") ||
        "";
      setCurrentAuthor(stored);
    }
    sessionStorage.setItem("shiftflow_workspace_open", "true");
    setShowStartup(false);
    setBackToFolder(false);
  };

  const handleCreateWorkspace = (userName: string) => {
    setConfig(INITIAL_CONFIG);
    setEntries([]);
    setUndoStack([]);
    setLastUndoAction(null);
    setWorkspaceFileName(null);
    setWorkspaceFileHandle(null);
    setWorkspaceFilePath(null);
    setReadOnly(false);
    setRevisionHistory([]);
    setShowChangeLog(false);
    openWorkspace(userName);
  };

  const handleOpenWorkspaceFile = async (
    file: WorkspaceFile,
    userName: string,
    fileReadOnly: boolean,
  ) => {
    let activeFile = file;

    // Jeżeli plik pochodzi z dysku w środowisku Tauri, odczytujemy najnowszą zawartość:
    if (isTauri() && file.path) {
      try {
        const freshContent = await readFileNative(file.path);
        if (freshContent) {
          const parsed = parseScheduleFile(freshContent);
          if (parsed.success && parsed.entries) {
            activeFile = {
              ...file,
              content: freshContent,
              config: parsed.config || file.config,
              entries: parsed.entries,
              revisions: parsed.revisions || file.revisions,
              modifiedBy: parsed.lastModifiedBy || file.modifiedBy,
            };
          }
        }
      } catch (e) {
        console.warn(
          "Nie udało się odczytać świeżej wersji z pliku w Tauri:",
          e,
        );
      }
    } else if (file.fileHandle) {
      // W środowisku przeglądarkowym z FileSystemFileHandle:
      try {
        const handle = file.fileHandle as FileSystemFileHandle;
        if (handle?.getFile) {
          const diskFile = await handle.getFile();
          const diskContent = await diskFile.text();
          const parsed = parseScheduleFile(diskContent);
          if (parsed.success && parsed.entries) {
            activeFile = {
              ...file,
              content: diskContent,
              config: parsed.config || file.config,
              entries: parsed.entries,
              revisions: parsed.revisions || file.revisions,
              modifiedBy: parsed.lastModifiedBy || file.modifiedBy,
            };
          }
        }
      } catch (e) {
        console.warn(
          "Nie udało się odczytać świeżej wersji z uchwytu pliku:",
          e,
        );
      }
    }

    if (activeFile.config) setConfig(activeFile.config);
    if (activeFile.entries) setEntries(activeFile.entries);
    setWorkspaceFileName(activeFile.name);
    setWorkspaceFileHandle(activeFile.fileHandle || null);
    setWorkspaceFilePath(activeFile.path || null);
    setReadOnly(fileReadOnly);
    setRevisionHistory(activeFile.revisions || []);
    setShowChangeLog(false);
    setUndoStack([]);
    setLastUndoAction(null);
    openWorkspace(userName);
  };

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("schedule_config", JSON.stringify(config));
    } catch (e) {
      console.warn("LocalStorage error:", e);
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem("schedule_entries", JSON.stringify(entries));
    } catch (e) {
      console.warn("LocalStorage error:", e);
    }
  }, [entries]);

  useEffect(() => {
    if (showStartup) return;
    const autosave = window.setTimeout(() => {
      localStorage.setItem(
        "shiftflow_autosave",
        JSON.stringify({ config, entries, savedAt: new Date().toISOString() }),
      );
    }, 800);
    return () => window.clearTimeout(autosave);
  }, [config, entries, showStartup]);

  /**
   * Główna funkcja zapisu grafiku (.shiftflow)
   * Obsługuje środowisko natywne Tauri (bezpośredni zapis do pliku na dysku lub okno dialogowe),
   * Web File System Access API oraz pobieranie pliku w przeglądarce.
   */
  const handleSaveFile = useCallback(async () => {
    if (readOnly || showStartup) return;

    const author = getAuthor();
    const timestamp = new Date().toISOString();
    const revision: ScheduleRevision = {
      id: `revision-${Date.now()}`,
      author,
      timestamp,
      summary: workspaceFileName
        ? `Zapisano ${workspaceFileName}`
        : "Zapisano stan grafiku",
      action: "save",
      details: `Liczba pozycji w grafiku: ${entries.length}`,
      entryCount: entries.length,
    };
    const nextHistory = [...revisionHistory, revision].slice(-100);
    setRevisionHistory(nextHistory);

    // Każdy zapis oznacza nową wersję graficzną udostępnioną pracownikom.
    // Aplikacja mobilna porównuje publishedAt, żeby wykryć nowszy plik.
    const publishedAt = timestamp;
    const publishCount =
      (Number(
        (() => {
          try {
            return JSON.parse(
              sessionStorage.getItem("shiftflow_publish_count") || "0",
            ) as number;
          } catch {
            return 0;
          }
        })(),
      ) || 0) + 1;
    try {
      sessionStorage.setItem("shiftflow_publish_count", String(publishCount));
    } catch (error) {
      console.warn("Nie udało się zapisać licznika wersji:", error);
    }

    const metadata = {
      lastModifiedBy: author,
      lastModifiedAt: timestamp,
      publishedAt,
      publishCount,
      revisions: nextHistory,
    };
    const content = createScheduleContent(config, entries, metadata);

    const updateFolderCache = (
      savedFilePath?: string | null,
      savedFileName?: string | null,
    ) => {
      try {
        const stored = sessionStorage.getItem("shiftflow_folder_files");
        if (stored) {
          const list: WorkspaceFile[] = JSON.parse(stored);
          const targetPath = savedFilePath || workspaceFilePath;
          const targetName = savedFileName || workspaceFileName;
          const index = list.findIndex(
            (f) =>
              (targetPath && f.path === targetPath) ||
              (targetName && f.name === targetName),
          );
          const updatedItem: WorkspaceFile = {
            name:
              targetName ||
              (targetPath ? targetPath.split("/").pop()! : "grafik.shiftflow"),
            path: targetPath || undefined,
            title: config.title || "Bez tytułu",
            employeeName: config.employeeName || "Nie podano",
            validFrom: config.validFrom || "Nie podano",
            modifiedAt: new Date().toLocaleString("pl-PL"),
            modifiedBy: author,
            content,
            revisions: nextHistory,
            config,
            entries,
          };
          if (index >= 0) {
            list[index] = { ...list[index], ...updatedItem };
          } else if (targetName) {
            list.unshift(updatedItem);
          }
          sessionStorage.setItem("shiftflow_folder_files", JSON.stringify(list));
        }
      } catch (e) {
        console.warn("Błąd aktualizacji pamięci podręcznej folderu:", e);
      }
    };

    // 1. Środowisko natywne Tauri
    if (isTauri()) {
      try {
        if (workspaceFilePath) {
          const success = await saveFileDirectNative(
            workspaceFilePath,
            content,
          );
          if (success) {
            updateFolderCache(workspaceFilePath, workspaceFileName);
            showSaveToast(
              `Zapisano zmiany w pliku: ${workspaceFileName || "grafik.shiftflow"}`,
            );
            return;
          }
        }

        // Nowy grafik bez przypisanej ścieżki -> natywne okno zapisu
        const defaultName =
          workspaceFileName ||
          `ShiftFlow_${config.employeeName ? config.employeeName.trim().replace(/\s+/g, "_") : "Firma"}_${new Date().toISOString().slice(0, 10)}.shiftflow`;
        const res = await saveFileWithDialogNative(
          defaultName,
          content,
          "Grafik ShiftFlow",
          "shiftflow",
        );
        if (res.success && res.filePath) {
          const fileName =
            res.filePath.split("/").pop()?.split("\\").pop() || res.filePath;
          setWorkspaceFilePath(res.filePath);
          setWorkspaceFileName(fileName);
          updateFolderCache(res.filePath, fileName);
          showSaveToast(`Pomyślnie zapisano plik: ${fileName}`);
        } else if (!res.success) {
          showSaveToast("Anulowano zapis pliku.", false);
        }
      } catch (err) {
        console.error("Błąd zapisu pliku w Tauri:", err);
        showSaveToast("Nie udało się zapisać pliku na dysku.", true);
      }
      return;
    }

    // 2. Przeglądarka z uchwytem FileSystemFileHandle (np. Chromium)
    if (workspaceFileHandle) {
      try {
        const handle = workspaceFileHandle as FileSystemFileHandle & {
          queryPermission: (options: {
            mode: "readwrite";
          }) => Promise<PermissionState>;
          requestPermission: (options: {
            mode: "readwrite";
          }) => Promise<PermissionState>;
        };
        const permission = await handle.queryPermission({
          mode: "readwrite",
        });
        if (permission !== "granted") {
          const requested = await handle.requestPermission({
            mode: "readwrite",
          });
          if (requested !== "granted") {
            showSaveToast("Brak uprawnień przeglądarki do zapisu pliku.", true);
            return;
          }
        }
        const writable = await workspaceFileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        updateFolderCache(null, workspaceFileName);
        showSaveToast(
          `Zapisano zmiany w: ${workspaceFileName || "grafik.shiftflow"}`,
        );
      } catch (error) {
        console.error("Nie udało się zapisać pliku przez FileHandle:", error);
        showSaveToast("Nie udało się zaktualizować otwartego pliku.", true);
      }
      return;
    }

    // 3. Przeglądarka Web fallback (showSaveFilePicker lub eksport do pliku)
    const defaultName =
      workspaceFileName ||
      `ShiftFlow_${config.employeeName ? config.employeeName.trim().replace(/\s+/g, "_") : "Firma"}_${new Date().toISOString().slice(0, 10)}.shiftflow`;
    const result = await saveScheduleContent(content, defaultName);
    if (result.success) {
      if (result.fileHandle) {
        setWorkspaceFileHandle(result.fileHandle);
        setWorkspaceFileName(result.fileHandle.name);
        updateFolderCache(null, result.fileHandle.name);
      } else {
        updateFolderCache(null, defaultName);
      }
      showSaveToast(`Zapisano plik: ${defaultName}`);
    } else {
      exportToScheduleFile(config, entries, defaultName, metadata);
      updateFolderCache(null, defaultName);
      showSaveToast(`Pobrano plik: ${defaultName}`);
    }
  }, [
    config,
    entries,
    revisionHistory,
    workspaceFileName,
    workspaceFilePath,
    workspaceFileHandle,
    readOnly,
    showStartup,
    currentAuthor,
    showSaveToast,
  ]);

  // Skrót klawiaturowy Cmd+S / Ctrl+S (w trybie capture, aby zablokować domyślny zapis strony przez Safari/Chrome/WebKit)
  useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      const isCmdOrCtrl = event.metaKey || event.ctrlKey;
      const isS = event.key?.toLowerCase() === "s" || event.code === "KeyS";
      if (!isCmdOrCtrl || !isS) return;
      if (showStartup || readOnly) return;

      event.preventDefault();
      event.stopPropagation();
      void handleSaveFile();
    };

    window.addEventListener("keydown", handleSaveShortcut, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleSaveShortcut, {
        capture: true,
      });
  }, [handleSaveFile, showStartup, readOnly]);

  // Handle Undo
  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;

    const actionToUndo = undoStack[undoStack.length - 1];
    const newStack = undoStack.slice(0, -1);
    setUndoStack(newStack);

    if (actionToUndo.type === "add" && actionToUndo.entry) {
      setEntries((prev) => prev.filter((e) => e.id !== actionToUndo.entry!.id));
    } else if (actionToUndo.type === "delete" && actionToUndo.entry) {
      setEntries((prev) => [...prev, actionToUndo.entry!]);
    } else if (actionToUndo.type === "edit" && actionToUndo.previousEntries) {
      setEntries(actionToUndo.previousEntries);
    } else if (actionToUndo.type === "clear" && actionToUndo.previousEntries) {
      setEntries(actionToUndo.previousEntries);
    } else if (actionToUndo.type === "import" && actionToUndo.previousEntries) {
      setEntries(actionToUndo.previousEntries);
    }

    setLastUndoAction(
      newStack.length > 0 ? newStack[newStack.length - 1] : null,
    );
  }, [undoStack]);

  // Keyboard shortcut for Undo (Ctrl+Z or Cmd+Z)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        // Prevent undo when typing inside an input/textarea
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;

        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo]);

  // Add or Edit entry
  const handleSaveEntry = (
    data: Omit<ScheduleEntry, "id" | "createdAt">,
    editId?: string,
  ) => {
    if (editId) {
      // Edit
      const prev = [...entries];
      const updated = entries.map((e) =>
        e.id === editId ? { ...e, ...data } : e,
      );
      setEntries(updated);

      const action: UndoAction = {
        id: `undo-${Date.now()}`,
        type: "edit",
        previousEntries: prev,
        currentEntries: updated,
        timestamp: Date.now(),
        description: `Edytowano wpis "${data.subject}"`,
      };
      setUndoStack((s) => [...s, action]);
      setLastUndoAction(action);
      recordEntryRevision(
        "edit",
        prev,
        updated,
        `${data.day}, ${data.startTime}-${data.endTime}`,
      );
    } else {
      // Add
      const newEntry: ScheduleEntry = {
        ...data,
        id: `entry-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        createdAt: Date.now(),
      };
      setEntries((prev) => [...prev, newEntry]);

      const action: UndoAction = {
        id: `undo-${Date.now()}`,
        type: "add",
        entry: newEntry,
        timestamp: Date.now(),
        description: `Dodano wpis "${data.subject}" (${data.day} ${data.startTime}-${data.endTime})`,
      };
      setUndoStack((s) => [...s, action]);
      setLastUndoAction(action);
      recordEntryRevision("add", entries, [...entries, newEntry]);
    }

    setSlotToPreFill(null);
    setEditingEntry(null);
  };

  const handleDeleteEntry = (id: string) => {
    const target = entries.find((e) => e.id === id);
    if (!target) return;

    const remaining = entries.filter((e) => e.id !== id);
    setEntries(remaining);

    const action: UndoAction = {
      id: `undo-${Date.now()}`,
      type: "delete",
      entry: target,
      timestamp: Date.now(),
      description: `Usunięto wpis "${target.subject}"`,
    };
    setUndoStack((s) => [...s, action]);
    setLastUndoAction(action);
    recordEntryRevision(
      "delete",
      entries,
      remaining,
      `${target.day}, ${target.startTime}-${target.endTime}`,
    );
  };

  const handleClearAll = () => {
    if (entries.length === 0) return;

    const prev = [...entries];
    setEntries([]);

    const action: UndoAction = {
      id: `undo-${Date.now()}`,
      type: "clear",
      previousEntries: prev,
      timestamp: Date.now(),
      description: `Wyczyszczono ${prev.length} wpisów z grafiku`,
    };
    setUndoStack((s) => [...s, action]);
    setLastUndoAction(action);
    recordEntryRevision("clear", prev, [], `Liczba wpisów: ${prev.length}`);
  };

  const handleLoadSampleWokro = () => {
    const newEntry: ScheduleEntry = {
      ...SAMPLE_WOKRO_ENTRY,
      id: `sample-${Date.now()}`,
      createdAt: Date.now(),
    };
    setEntries((prev) => [...prev, newEntry]);

    const action: UndoAction = {
      id: `undo-${Date.now()}`,
      type: "add",
      entry: newEntry,
      timestamp: Date.now(),
      description: `Wstawiono przykładowy wpis "WOKRO"`,
    };
    setUndoStack((s) => [...s, action]);
    setLastUndoAction(action);
    recordEntryRevision(
      "add",
      entries,
      [...entries, newEntry],
      "Wstawiono dane przykładowe",
    );
  };

  const handleImportFromImage = (
    configUpdate: Partial<ScheduleConfig>,
    newEntries: ScheduleEntry[],
  ) => {
    const prevEntries = [...entries];

    if (Object.keys(configUpdate).length > 0) {
      setConfig((c) => ({ ...c, ...configUpdate }));
    }

    if (newEntries.length > 0) {
      setEntries(newEntries);
    }

    const action: UndoAction = {
      id: `undo-${Date.now()}`,
      type: "import",
      previousEntries: prevEntries,
      currentEntries: newEntries,
      timestamp: Date.now(),
      description: `Zaimportowano grafik ze zdjęcia (${newEntries.length} wpisów)`,
    };
    setUndoStack((s) => [...s, action]);
    setLastUndoAction(action);
    recordEntryRevision(
      "import",
      prevEntries,
      newEntries,
      `Liczba wpisów: ${newEntries.length}`,
    );
  };

  const handleSlotClick = (day: DayOfWeek, startTime: string) => {
    setEditingEntry(null);
    setSlotToPreFill({ day, startTime });
    setIsAddModalOpen(true);
  };

  const handleEditClick = (entry: ScheduleEntry) => {
    setSlotToPreFill(null);
    setEditingEntry(entry);
    setIsAddModalOpen(true);
  };

  const handleExportFundingPdf = async () => {
    try {
      await exportFundingSourcesToPdf(entries, config);
    } catch (err) {
      console.error("Błąd podczas generowania PDF rozliczeń:", err);
      alert("Wystąpił błąd podczas generowania pliku PDF z rozliczeniami.");
    }
  };

  const handleImportSchedule = (
    importedConfig: ScheduleConfig | undefined,
    importedEntries: ScheduleEntry[],
    mode: "replace" | "merge",
  ) => {
    const prevEntries = [...entries];

    if (mode === "replace") {
      if (importedConfig) {
        setConfig(importedConfig);
      }
      setEntries(importedEntries);
    } else {
      const existingIds = new Set(entries.map((e) => e.id));
      const normalized = importedEntries.map((e) =>
        existingIds.has(e.id)
          ? {
              ...e,
              id: `entry-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            }
          : e,
      );
      setEntries((prev) => [...prev, ...normalized]);
    }

    const action: UndoAction = {
      id: `undo-${Date.now()}`,
      type: "import",
      previousEntries: prevEntries,
      currentEntries:
        mode === "replace"
          ? importedEntries
          : [...prevEntries, ...importedEntries],
      timestamp: Date.now(),
      description: `Wczytano grafik (${importedEntries.length} wpisów)`,
    };
    setUndoStack((s) => [...s, action]);
    setLastUndoAction(action);
    recordEntryRevision(
      "import",
      prevEntries,
      mode === "replace" ? importedEntries : [...prevEntries, ...importedEntries],
      `Tryb: ${mode}, liczba wpisów: ${importedEntries.length}`,
    );
  };

  const handleConfigSave = (nextConfig: ScheduleConfig) => {
    const changes: string[] = [];
    if (
      config.startHour !== nextConfig.startHour ||
      config.endHour !== nextConfig.endHour
    ) {
      changes.push(
        `oś godzinowa: ${config.startHour}-${config.endHour} → ${nextConfig.startHour}-${nextConfig.endHour}`,
      );
    }
    if (config.title !== nextConfig.title)
      changes.push("zmieniono tytuł grafiku");
    if (config.employeeName !== nextConfig.employeeName)
      changes.push("zmieniono pracownika");
    setConfig(nextConfig);
    if (changes.length > 0)
      appendChangeLog(
        "config",
        "Zmieniono ustawienia grafiku",
        changes.join(", "),
      );
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      await printSchedule();
    } catch (error) {
      console.error("Błąd podczas uruchamiania drukowania:", error);
      alert(
        "Nie udało się otworzyć okna drukowania. Upewnij się, że drukarka lub podgląd systemowy jest dostępny.",
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const handleExportSchedulePdf = async () => {
    setIsExportingPdf(true);
    try {
      await exportScheduleToPdf(config);
    } catch (error) {
      console.error("Błąd podczas eksportu grafiku do PDF:", error);
      alert("Nie udało się zapisać grafiku do formatu PDF.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  /** Eksport grafiku do pliku kalendarza .ics (do zaimportowania na telefonie). */
  const handleExportIcs = async () => {
    try {
      const result = await exportScheduleToIcs({
        config,
        entries,
        includeReminder: true,
      });
      const suffix = result.warnings.length > 0
        ? ` (${result.warnings.length} wpisów pominięto)`
        : "";
      showSaveToast(
        `Zapisano ${result.filename} — ${result.eventCount} wydarzeń${suffix}.`,
      );
    } catch (error) {
      console.error("Błąd podczas eksportu grafiku do kalendarza:", error);
      alert("Nie udało się przygotować pliku kalendarza (.ics).");
    }
  };

  const handleBackToStart = () => {
    sessionStorage.removeItem("shiftflow_workspace_open");
    setBackToFolder(false);
    setShowStartup(true);
  };

  // Powrót do widoku folderu (listy plików grafiku), a nie do ekranu startowego.
  // Przydatne, gdy użytkownik otworzył plik z folderu i chce powrócić do listy.
  const handleBackToFolder = () => {
    sessionStorage.removeItem("shiftflow_workspace_open");
    setBackToFolder(true);
    setShowStartup(true);
  };

  // RODO art. 17 — trwałe usunięcie danych użytkownika z przeglądarki
  const handleEraseMyData = () => {
    setIsRodoModalOpen(false);
    setShowStartup(true);
    setConfig(INITIAL_CONFIG);
    setEntries(INITIAL_ENTRIES);
    sessionStorage.removeItem("shiftflow_workspace_open");
    window.location.reload();
  };

  if (showStartup) {
    return (
      <>
        <StartupScreen
          onCreate={handleCreateWorkspace}
          onOpen={handleOpenWorkspaceFile}
          onOpenRodo={() => setIsRodoModalOpen(true)}
          initialFolderView={backToFolder}
        />
        <RodoInfoModal
          isOpen={isRodoModalOpen}
          onClose={() => setIsRodoModalOpen(false)}
          onEraseData={handleEraseMyData}
        />
      </>
    );
  }

  // Podgląd mobilny renderujemy wewnątrz tego samego okna. `window.open`
  // nie działa w aplikacji Tauri (blokuje tworzenie nowych okien), dlatego
  // koordynator ogląda widok pracownika w miejscu, a nie w nowej karcie.
  if (showMobilePreview) {
    return (
      <MobilePreviewFrame onExit={() => setShowMobilePreview(false)}>
        <MobileApp
          initialSnapshot={{
            storageVersion: 1,
            config,
            entries,
            revisions: revisionHistory,
            lastModifiedBy:
              localStorage.getItem("shiftflow_user_name") ||
              localStorage.getItem("mspdion_user_name") ||
              currentAuthor ||
              undefined,
            sourceName: workspaceFileName ?? undefined,
            savedAt: new Date().toISOString(),
          }}
        />
      </MobilePreviewFrame>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900 flex flex-col antialiased">
      {/* Navigation and Actions */}
      <HeaderBar
        config={config}
        entries={entries}
        lastUndoAction={lastUndoAction}
        onOpenAddModal={() => {
          setEditingEntry(null);
          setSlotToPreFill(null);
          setIsAddModalOpen(true);
        }}
        onUndo={handleUndo}
        onOpenConfigModal={() => setIsConfigModalOpen(true)}
        onSaveFile={handleSaveFile}
        onExportMspdion={() => exportToScheduleFile(config, entries)}
        onExportSchedulePdf={handleExportSchedulePdf}
        onExportFundingPdf={handleExportFundingPdf}
        onExportIcs={handleExportIcs}
        onOpenMobilePreview={() => setShowMobilePreview(true)}
        onOpenImportModal={() => setIsImportModalOpen(true)}
        onPrint={handlePrint}
        isPrinting={isPrinting}
        isExportingPdf={isExportingPdf}
        onClearAll={handleClearAll}
        readOnly={readOnly}
        onBackToStart={handleBackToStart}
        onBackToFolder={hasFolderFiles ? handleBackToFolder : undefined}
        showChangeLog={showChangeLog}
        onToggleChangeLog={() => setShowChangeLog((previous) => !previous)}
        showCoordinatorPanel={showCoordinatorPanel}
        onToggleCoordinatorPanel={() =>
          setShowCoordinatorPanel((prev) => !prev)
        }
        onOpenRodo={() => setIsRodoModalOpen(true)}
      />

      {/* Main Workspace Sheet Area */}
      <main className="flex-1 p-3 sm:p-6 overflow-x-auto">
        <div className="max-w-[1280px] mx-auto space-y-4">
          {/* Visual Schedule Grid matching screenshots */}
          <ScheduleGrid
            config={config}
            entries={entries}
            onAddAtSlot={handleSlotClick}
            onEditEntry={handleEditClick}
            onDeleteEntry={handleDeleteEntry}
            onUpdateConfig={
              readOnly
                ? undefined
                : (partial) => setConfig((c) => ({ ...c, ...partial }))
            }
            readOnly={readOnly}
          />

          {showChangeLog && revisionHistory.length > 0 && (
            <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs print:hidden">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-zinc-900">
                    Historia wersji
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500">
                    Ostatnie zapisy pliku{" "}
                    {workspaceFileName || "bieżącego grafiku"}
                  </p>
                </div>
                <span className="text-xs font-semibold text-zinc-500">
                  {revisionHistory.length} rewizji
                </span>
              </div>
              <div className="mt-3 divide-y divide-zinc-100">
                {[...revisionHistory]
                  .reverse()
                  .slice(0, 8)
                  .map((revision) => (
                    <div
                      key={revision.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="font-semibold text-zinc-800">
                        <span className="block">{revision.summary}</span>
                        {revision.details && (
                          <span className="mt-0.5 block text-[11px] font-normal text-zinc-500">
                            {revision.details}
                          </span>
                        )}
                      </span>
                      <span className="text-zinc-500">
                        {revision.author} ·{" "}
                        {new Date(revision.timestamp).toLocaleString("pl-PL")}
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* Panel koordynatora / instytucji i finansowania (ukryty z grafiku, dostępny na życzenie) */}
          {showCoordinatorPanel && (
            <div className="pt-2">
              <CreatorDashboard entries={entries} config={config} />
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      <AddEntryModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setSlotToPreFill(null);
          setEditingEntry(null);
        }}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
        config={config}
        entries={entries}
        initialData={
          editingEntry
            ? editingEntry
            : slotToPreFill
              ? { day: slotToPreFill.day, startTime: slotToPreFill.startTime }
              : null
        }
        editId={editingEntry?.id}
      />

      <ConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        config={config}
        entries={entries}
        onSave={handleConfigSave}
      />

      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportSchedule}
      />

      {/* Undo Toast */}
      <UndoToast
        lastAction={lastUndoAction}
        onUndo={handleUndo}
        onDismiss={() => setLastUndoAction(null)}
      />

      {/* RODO / ochrona danych */}
      <RodoInfoModal
        isOpen={isRodoModalOpen}
        onClose={() => setIsRodoModalOpen(false)}
        onEraseData={handleEraseMyData}
      />

      {/* Komunikat o zapisie pliku (toast) */}
      {saveToast && (
        <div
          role="status"
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-xs font-bold shadow-2xl animate-in fade-in slide-in-from-bottom-2 ${
            saveToast.isError
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-emerald-300 bg-emerald-950 text-white"
          }`}
        >
          {saveToast.isError ? (
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{saveToast.message}</span>
          <button
            type="button"
            onClick={() => setSaveToast(null)}
            className="ml-2 rounded p-0.5 text-zinc-400 hover:text-white cursor-pointer"
            aria-label="Zamknij powiadomienie"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Modal uzupełniania danych autora */}
      {isAuthorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-zinc-200 w-full max-w-md p-6">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-900 shrink-0">
                  <UserRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Tożsamość autora edycji
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Wymagane do audytu zmian i zapisu grafiku
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthorModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = authorInput.trim();
                if (!trimmed) return;
                localStorage.setItem("shiftflow_user_name", trimmed);
                setCurrentAuthor(trimmed);
                setIsAuthorModalOpen(false);
                showSaveToast(`Zaktualizowano autora: ${trimmed}`);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Imię i nazwisko (lub funkcja):
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  placeholder="np. Anna Nowak (Koordynator)"
                  value={authorInput}
                  onChange={(e) => setAuthorInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-medium"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Dane te zostaną zapisane lokalnie w pamięci programu oraz
                  dołączone do każdej rewizji pliku grafiku.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAuthorModalOpen(false)}
                  className="px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-lg"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={!authorInput.trim()}
                  className="px-4 py-2 text-xs font-bold text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 rounded-lg shadow-xs cursor-pointer"
                >
                  Zapisz dane
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
