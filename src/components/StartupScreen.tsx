import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  FolderOpen,
  FilePlus2,
  UserRound,
  Clock3,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  X,
  Search,
} from "lucide-react";
import { parseScheduleFile } from "../utils/scheduleFormat";
import { isScheduleFileName } from "../utils/nativeBridge";
import { isTauri, listScheduleFilesNative } from "../utils/tauriBridge";
import { ScheduleConfig, ScheduleEntry } from "../types";

export interface WorkspaceFile {
  file?: File;
  fileHandle?: FileSystemFileHandle;
  /** Ścieżka pliku na dysku (tylko wersja natywna Tauri). */
  path?: string;
  content?: string;
  name: string;
  title: string;
  employeeName: string;
  validFrom: string;
  modifiedAt: string;
  modifiedBy: string;
  revisions?: {
    id: string;
    author: string;
    timestamp: string;
    summary: string;
  }[];
  config?: ScheduleConfig;
  entries?: ScheduleEntry[];
}

interface StartupScreenProps {
  onCreate: (userName: string) => void;
  onOpen: (file: WorkspaceFile, userName: string, readOnly: boolean) => void;
  onOpenRodo?: () => void;
  /** Gdy true, po zamontowaniu pokazuje widok folderu z listą plików zamiast
      domyślnego ekranu "Start". Używane przy powrocie z edytora. */
  initialFolderView?: boolean;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({
  onCreate,
  onOpen,
  onOpenRodo,
  initialFolderView = false,
  }) => {
  const [folderView, setFolderView] = useState(initialFolderView);
  const [userName, setUserName] = useState(
    () =>
      localStorage.getItem("shiftflow_user_name") ||
      localStorage.getItem("mspdion_user_name") ||
      "",
  );
  const [files, setFiles] = useState<WorkspaceFile[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem("shiftflow_folder_files") || "[]");
    } catch {
      return [];
    }
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Wyszukiwanie grafików w widoku folderu (po nazwie pliku, tytule, pracowniku, dacie)
  const [fileSearch, setFileSearch] = useState("");
  const fileSearchNormalized = fileSearch.trim().toLowerCase();
  const filteredFiles = fileSearchNormalized
    ? files.filter((file) =>
        [file.title, file.name, file.employeeName, file.validFrom, file.modifiedBy]
          .filter(Boolean)
          .some((field) => field!.toLowerCase().includes(fileSearchNormalized)),
      )
    : files;
  const userNameInputRef = useRef<HTMLInputElement>(null);
  const [nameModal, setNameModal] = useState<{
    title: string;
    action: (name: string) => void;
  } | null>(null);
  const [modalInput, setModalInput] = useState("");
  const modalInputRef = useRef<HTMLInputElement>(null);

  const refreshDirectoryFiles = useCallback(async (dirPath?: string) => {
    if (!isTauri()) return;
    const targetDir = dirPath || sessionStorage.getItem("shiftflow_folder_dir_path");
    if (!targetDir) return;
    try {
      setIsRefreshing(true);
      const raw = await listScheduleFilesNative(targetDir);
      if (!raw) return;
      const loaded: WorkspaceFile[] = [];
      for (const item of raw) {
        const parsed = parseScheduleFile(item.content);
        if (!parsed.success || !parsed.entries) continue;
        loaded.push({
          file: new File([item.content], item.name, {
            type: "application/json",
            lastModified: item.last_modified,
          }),
          path: item.path,
          content: item.content,
          name: item.name,
          title: parsed.config?.title || "Bez tytułu",
          employeeName: parsed.config?.employeeName || "Nie podano",
          validFrom: parsed.config?.validFrom || "Nie podano",
          modifiedAt: new Date(item.last_modified).toLocaleString("pl-PL"),
          modifiedBy: parsed.lastModifiedBy || "Nie podano",
          revisions: parsed.revisions,
          config: parsed.config,
          entries: parsed.entries,
        });
      }
      const sorted = loaded.sort((a, b) => a.name.localeCompare(b.name, "pl"));
      setFiles(sorted);
      sessionStorage.setItem(
        "shiftflow_folder_files",
        JSON.stringify(
          sorted.map(({ file: _file, fileHandle: _handle, ...item }) => item),
        ),
      );
    } catch (e) {
      console.warn("Błąd odświeżania folderu w Tauri:", e);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const refreshFromStorage = useCallback(() => {
    try {
      const stored = sessionStorage.getItem("shiftflow_folder_files");
      if (stored) {
        setFiles(JSON.parse(stored));
      }
    } catch {
      // ignore
    }
  }, []);

  // Automatyczne odświeżenie danych przy powrocie do folderu lub montowaniu komponentu
  useEffect(() => {
    refreshFromStorage();
    if (folderView && isTauri()) {
      refreshDirectoryFiles();
    }
  }, [folderView, initialFolderView, refreshFromStorage, refreshDirectoryFiles]);

  const folderInputProps = {
    webkitdirectory: "",
  } as unknown as React.InputHTMLAttributes<HTMLInputElement>;

  const requestUserName = (actionTitle: string, onValid: (name: string) => void) => {
    const trimmed = userName.trim();
    if (trimmed) {
      setError(null);
      localStorage.setItem("shiftflow_user_name", trimmed);
      onValid(trimmed);
      return;
    }

    setError("Aby rozpocząć edycję lub utworzyć grafik, musisz podać swoje imię i nazwisko.");
    setModalInput("");
    setNameModal({
      title: actionTitle,
      action: onValid,
    });
    setTimeout(() => {
      modalInputRef.current?.focus();
    }, 50);
  };

  const handleModalSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = modalInput.trim();
    if (!trimmed) {
      modalInputRef.current?.focus();
      return;
    }
    setUserName(trimmed);
    localStorage.setItem("shiftflow_user_name", trimmed);
    setError(null);
    const action = nameModal?.action;
    setNameModal(null);
    if (action) {
      action(trimmed);
    }
  };

  const chooseFolder = async (selectedFiles: FileList | null) => {
    if (!selectedFiles) return;
    setError(null);
    const loaded: WorkspaceFile[] = [];

    for (const file of Array.from(selectedFiles)) {
      if (!isScheduleFileName(file.name)) continue;
      try {
        const parsed = parseScheduleFile(await file.text());
        if (!parsed.success || !parsed.entries) continue;
        loaded.push({
          file,
          content: await file.text(),
          name: file.name,
          title: parsed.config?.title || "Bez tytułu",
          employeeName: parsed.config?.employeeName || "Nie podano",
          validFrom: parsed.config?.validFrom || "Nie podano",
          modifiedAt: new Date(file.lastModified).toLocaleString("pl-PL"),
          modifiedBy: parsed.lastModifiedBy || "Nie podano",
          revisions: parsed.revisions,
          config: parsed.config,
          entries: parsed.entries,
        });
      } catch {
        // Ignore invalid files and keep the workspace list usable.
      }
    }

    if (loaded.length === 0) {
      setError("Wybrany folder nie zawiera poprawnych plików grafiku (.shiftflow / .mspdion).");
    }
    const sorted = loaded.sort((a, b) => a.name.localeCompare(b.name, "pl"));
    setFiles(sorted);
    sessionStorage.setItem(
      "shiftflow_folder_files",
      JSON.stringify(
        sorted.map(({ file: _file, fileHandle: _handle, ...item }) => item),
      ),
    );
  };

  const chooseSingleFile = async (file: File | undefined) => {
    if (!file || !isScheduleFileName(file.name)) return;
    const content = await file.text();
    const parsed = parseScheduleFile(content);
    if (!parsed.success || !parsed.entries) {
      setError("Nie udało się odczytać tego pliku grafiku.");
      return;
    }
    onOpen(
      {
        file,
        content,
        name: file.name,
        title: parsed.config?.title || "Bez tytułu",
        employeeName: parsed.config?.employeeName || "Nie podano",
        validFrom: parsed.config?.validFrom || "Nie podano",
        modifiedAt: new Date(file.lastModified).toLocaleString("pl-PL"),
        modifiedBy: parsed.lastModifiedBy || "Nie podano",
        revisions: parsed.revisions,
        config: parsed.config,
        entries: parsed.entries,
      },
      "",
      true,
    );
  };

  const chooseDirectory = async () => {
    if (isTauri()) {
      // Wersja natywna: systemowy wybór folderu, pliki czyta backend Rust.
      const { open } = await import("@tauri-apps/plugin-dialog");
      const directory = await open({
        directory: true,
        multiple: false,
        title: "Wybierz folder z grafikami",
      });
      if (!directory || typeof directory !== "string") return;
      sessionStorage.setItem("shiftflow_folder_dir_path", directory);
      await refreshDirectoryFiles(directory);
      setFolderView(true);
      return;
    }
    if (!window.isSecureContext) {
      setError(
        "Chrome wymaga localhost albo HTTPS do pracy na folderze. Otwórz aplikację przez http://localhost:3000.",
      );
      setFolderView(true);
      return;
    }
    const picker = (
      window as Window & {
        showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (!picker) {
      setError(
        "Wybór folderu i zapis bezpośredni działają w Chrome tylko przez localhost albo HTTPS. Na tym adresie możesz użyć przeglądania plików.",
      );
      setFolderView(true);
      return;
    }
    let directory: FileSystemDirectoryHandle;
    try {
      directory = await picker();
    } catch {
      return;
    }
    const loaded: WorkspaceFile[] = [];
    for await (const handle of directory.values()) {
      if (
        handle.kind !== "file" ||
        !isScheduleFileName(handle.name)
      )
        continue;
      const file = await handle.getFile();
      const content = await file.text();
      const parsed = parseScheduleFile(content);
      if (!parsed.success || !parsed.entries) continue;
      loaded.push({
        file,
        fileHandle: handle,
        content,
        name: handle.name,
        title: parsed.config?.title || "Bez tytułu",
        employeeName: parsed.config?.employeeName || "Nie podano",
        validFrom: parsed.config?.validFrom || "Nie podano",
        modifiedAt: new Date(file.lastModified).toLocaleString("pl-PL"),
        modifiedBy: parsed.lastModifiedBy || "Nie podano",
        revisions: parsed.revisions,
        config: parsed.config,
        entries: parsed.entries,
      });
    }
    const sorted = loaded.sort((a, b) => a.name.localeCompare(b.name, "pl"));
    setFiles(sorted);
    sessionStorage.setItem(
      "shiftflow_folder_files",
      JSON.stringify(
        sorted.map(({ file: _file, fileHandle: _handle, ...item }) => item),
      ),
    );
    setFolderView(true);
  };

  const saveUserName = () => {
    const trimmed = userName.trim();
    if (!trimmed) {
      setError("Podaj imię i nazwisko użytkownika.");
      return false;
    }
    localStorage.setItem("shiftflow_user_name", trimmed);
    return true;
  };

  return (
    <main className="min-h-screen bg-zinc-100 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Wyróżniony nagłówek z kartą tożsamości użytkownika */}
        <div className="mb-8 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                ShiftFlow
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-950">
                Twoje grafiki firmowe
              </h1>
              <p className="mt-1 text-sm text-zinc-600">
                Twórz, udostępniaj i pobieraj harmonogramy pracy dla swojej firmy.
              </p>
            </div>

            {/* Panel tożsamości autora */}
            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800">
                <UserRound className="h-4 w-4 text-zinc-600" />
                <span>Użytkownik edytujący:</span>
                {userName.trim() ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    Zapisany
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600">
                    <UserRound className="h-3 w-3 text-zinc-400" />
                    Wymagane do edycji
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-80">
                <input
                  ref={userNameInputRef}
                  value={userName}
                  onChange={(event) => {
                    const val = event.target.value;
                    setUserName(val);
                    if (val.trim()) {
                      localStorage.setItem("shiftflow_user_name", val.trim());
                      setError(null);
                    }
                  }}
                  placeholder="Wpisz imię i nazwisko (np. Anna Nowak)"
                  className={`w-full rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors outline-none ${
                    error && !userName.trim()
                      ? "border-red-400 bg-red-50/50 text-red-950 ring-2 ring-red-200 placeholder:text-red-300"
                      : "border-zinc-300 bg-white text-zinc-900 focus:border-zinc-800 focus:ring-1 focus:ring-zinc-800"
                  }`}
                />
              </div>

              <p className="text-[11px] text-zinc-400">
                Imię i nazwisko autora zmian w historii wersji grafiku.
              </p>
            </div>
          </div>

          {/* Wyrazisty alert o błędzie walidacji nazwiska */}
          {error && (
            <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border-2 border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900 shadow-xs">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => userNameInputRef.current?.focus()}
                className="shrink-0 rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white shadow-xs hover:bg-red-700"
              >
                Wpisz imię tutaj →
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => requestUserName("Nowy grafik", (name) => onCreate(name))}
            className="group rounded-xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md"
          >
            <FilePlus2 className="h-7 w-7 text-zinc-900" />
            <h2 className="mt-5 text-lg font-bold text-zinc-950">
              Edytor grafików
            </h2>
            <p className="mt-2 text-sm text-zinc-600">
              Otwórz pusty edytor i rozpocznij nowy dokument.
            </p>
          </button>

          <button
            type="button"
            onClick={chooseDirectory}
            className="cursor-pointer rounded-xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md"
          >
            <FolderOpen className="h-7 w-7 text-zinc-900" />
            <h2 className="mt-5 text-lg font-bold text-zinc-950">
              Pracuj na folderze
            </h2>
            <p className="mt-2 text-sm text-zinc-600">
              Wybierz folder zawierający pliki grafiku (`.shiftflow`, `.mspdion`) i otwórz wybrany plan.
            </p>
          </button>

          <label className="cursor-pointer rounded-xl border border-zinc-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md">
            <FilePlus2 className="h-7 w-7 text-zinc-900" />
            <h2 className="mt-5 text-lg font-bold text-zinc-950">
              Przeglądaj plik
            </h2>
            <p className="mt-2 text-sm text-zinc-600">
              Otwórz pojedynczy grafik bez edycji i bez nazwy użytkownika.
            </p>
            <input
              type="file"
              accept=".shiftflow,.grafik,.mspdion,.json"
              onChange={(event) => chooseSingleFile(event.target.files?.[0])}
              className="hidden"
            />
          </label>
        </div>

        {folderView && (
          <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-zinc-950">Folder grafików</h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Wybierz folder, aby wczytać jego pliki grafiku.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFolderView(false)}
                className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
              >
                Wróć
              </button>
            </div>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-xs font-bold text-white">
              <FolderOpen className="h-4 w-4" /> Wybierz folder
              <input
                type="file"
                multiple
                accept=".shiftflow,.grafik,.mspdion,.json"
                onChange={(event) => chooseFolder(event.target.files)}
                className="hidden"
                {...folderInputProps}
              />
            </label>
          </section>
        )}

        {folderView && files.length > 0 && (
          <section className="mt-8 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
            <div className="border-b border-zinc-200 px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-zinc-950">Pliki w folderze</h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {files.length} {files.length === 1 ? "plik grafiku" : "plików grafiku"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => isTauri() ? refreshDirectoryFiles() : refreshFromStorage()}
                disabled={isRefreshing}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer disabled:opacity-60"
                title="Odśwież listę plików z folderu"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-zinc-900" : "text-zinc-600"}`} />
                <span>{isRefreshing ? "Odświeżam..." : "Odśwież"}</span>
              </button>
            </div>
            {/* Wyszukiwanie grafików w folderze */}
            <div className="border-b border-zinc-200 px-5 py-3">
              <div className="relative max-w-sm">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder="Szukaj: nazwa grafiku, pliku, pracownik, data..."
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-50 py-1.5 pl-8 pr-8 text-xs font-semibold text-zinc-800 outline-none focus:bg-white focus:ring-2 focus:ring-zinc-800"
                />
                {fileSearch && (
                  <button
                    type="button"
                    onClick={() => setFileSearch("")}
                    title="Wyczyść wyszukiwanie"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <div className="divide-y divide-zinc-100">
              {filteredFiles.length === 0 ? (
                <div className="px-5 py-6 text-center text-xs text-zinc-500">
                  Brak grafików pasujących do wyszukiwania.
                </div>
              ) : (
              filteredFiles.map((file) => (
                <div
                  key={file.name}
                  className="grid w-full gap-3 px-5 py-4 transition hover:bg-zinc-50/80 md:grid-cols-[1.4fr_1fr_1fr_1fr_auto] md:items-center"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-zinc-900 block truncate">
                      {file.title}
                    </span>
                    <span className="text-xs font-normal text-zinc-500 block truncate mt-0.5">
                      {file.name}
                    </span>
                  </div>
                  <span className="text-sm font-medium text-zinc-800">
                    {file.employeeName}
                  </span>
                  <span className="text-sm text-zinc-600">
                    Od: {file.validFrom}
                  </span>
                  <div className="text-xs text-zinc-500">
                    <span className="flex items-center gap-1 text-zinc-600">
                      <Clock3 className="h-3.5 w-3.5 text-zinc-400" />
                      {file.modifiedAt}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-zinc-400">Autor: {file.modifiedBy}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpen(file, "", true)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                    >
                      Przeglądaj
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        requestUserName(
                          `Edycja grafiku: ${file.title || file.name}`,
                          (name) => onOpen(file, name, false),
                        );
                      }}
                      className="rounded-lg bg-zinc-900 px-3 py-1.5 text-white hover:bg-zinc-800 transition-colors cursor-pointer shadow-2xs"
                    >
                      Edytuj
                    </button>
                  </div>
                </div>
              ))
              )}
            </div>
          </section>
        )}

        <p className="mt-8 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Dane grafików zapisywane są wyłącznie lokalnie na tym urządzeniu.{" "}
          {onOpenRodo && (
            <button
              type="button"
              onClick={onOpenRodo}
              className="font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
            >
              Informacja o przetwarzaniu danych (RODO)
            </button>
          )}
        </p>
      </div>

      {/* Modal wymagania imienia i nazwiska */}
      {nameModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-zinc-950">
                <UserRound className="h-5 w-5 text-indigo-600" />
                <h3 className="text-lg font-bold">Podaj swoje imię i nazwisko</h3>
              </div>
              <button
                type="button"
                onClick={() => setNameModal(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-xs text-zinc-600 leading-relaxed">
              Przed rozpoczęciem edycji (<strong>{nameModal.title}</strong>) musisz podać
              swoje imię i nazwisko. Zostanie ono przypisane jako autor modyfikacji w pliku
              oraz w nagłówku arkusza.
            </p>

            <form onSubmit={handleModalSubmit} className="mt-4">
              <label className="block text-xs font-semibold text-zinc-700">
                Twoje imię i nazwisko:
              </label>
              <input
                ref={modalInputRef}
                value={modalInput}
                onChange={(e) => setModalInput(e.target.value)}
                placeholder="np. Anna Nowak"
                className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white focus:ring-2 focus:ring-zinc-200"
              />

              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setNameModal(null)}
                  className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={!modalInput.trim()}
                  className="rounded-xl bg-zinc-900 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-zinc-800 disabled:opacity-40"
                >
                  Zatwierdź i przejdź do edycji →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
