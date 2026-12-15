/**
 * Mostek do środowiska natywnego Tauri (z zachowaniem pełnej kompatybilności w przeglądarce web).
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

async function getTauriInvoke() {
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke;
  } catch {
    const internals = (window as any).__TAURI_INTERNALS__;
    if (internals?.invoke) {
      return (cmd: string, args?: Record<string, unknown>) => internals.invoke(cmd, args);
    }
    throw new Error('Brak dostępu do API Tauri');
  }
}

/**
 * Zapisuje dane bezpośrednio do ścieżki pliku w systemie (bez wyświetlania okna dialogowego).
 */
export async function saveFileDirectNative(
  filePath: string,
  contentOrBytes: string | Uint8Array,
): Promise<boolean> {
  if (!isTauri()) return false;
  const bytes = typeof contentOrBytes === 'string'
    ? Array.from(new TextEncoder().encode(contentOrBytes))
    : Array.from(contentOrBytes);

  const invoke = await getTauriInvoke();
  await invoke('write_file', {
    path: filePath,
    bytes,
  });
  return true;
}

/**
 * Odczytuje treść tekstową pliku ze ścieżki w środowisku natywnym Tauri.
 */
export async function readFileNative(filePath: string): Promise<string | null> {
  if (!isTauri()) return null;
  try {
    const invoke = await getTauriInvoke();
    return await invoke('read_file', { path: filePath });
  } catch (error) {
    console.error('Błąd odczytu pliku w Tauri:', error);
    return null;
  }
}

/**
 * Pobiera listę plików grafiku (.shiftflow, .grafik, .mspdion) ze wskazanego folderu w środowisku natywnym Tauri.
 */
export async function listScheduleFilesNative(
  directoryPath: string,
): Promise<{ name: string; path: string; content: string; last_modified: number }[] | null> {
  if (!isTauri()) return null;
  try {
    const invoke = await getTauriInvoke();
    return await invoke('list_schedule_files', { path: directoryPath });
  } catch (error) {
    console.error('Błąd odczytu folderu w Tauri:', error);
    return null;
  }
}

export const listMspdionFilesNative = listScheduleFilesNative;

/**
 * Zapisuje dane do pliku przez natywne okno wyboru ścieżki i zwraca wybraną ścieżkę.
 */
export async function saveFileWithDialogNative(
  suggestedName: string,
  contentOrBytes: string | Uint8Array,
  filterName = 'Grafik ShiftFlow',
  extension = 'shiftflow',
): Promise<{ success: boolean; filePath?: string }> {
  if (!isTauri()) return { success: false };
  const { save } = await import('@tauri-apps/plugin-dialog');
  const filePath = await save({
    defaultPath: suggestedName.endsWith(`.${extension}`) ? suggestedName : `${suggestedName}.${extension}`,
    filters: [{ name: filterName, extensions: [extension] }],
  });
  if (!filePath) return { success: false };

  const success = await saveFileDirectNative(filePath, contentOrBytes);
  return { success, filePath: success ? filePath : undefined };
}

/**
 * Zapisuje dane do pliku przez natywne okno dialogowe systemu operacyjnego.
 * Zwraca true, jeśli plik został zapisany.
 */
export async function saveBlobNative(filename: string, blob: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const ext = filename.split('.').pop() || 'shiftflow';
  const res = await saveFileWithDialogNative(filename, bytes, 'Plik grafiku', ext);
  return res.success;
}

/**
 * Drukuje dokument PDF przez natywny silnik Tauri (panel druku macOS NSPrintOperation lub systemowy Podgląd).
 * Przekazuje surowe bajty PDF do komendy Rust `print_pdf`.
 */
export async function printPdfNative(blobOrBytes: Blob | Uint8Array): Promise<string> {
  if (!isTauri()) {
    throw new Error('Środowisko natywne Tauri nie jest aktywne');
  }

  const bytes = blobOrBytes instanceof Blob
    ? new Uint8Array(await blobOrBytes.arrayBuffer())
    : blobOrBytes;

  const internals = (window as any).__TAURI_INTERNALS__;
  if (internals?.invoke) {
    return internals.invoke('print_pdf', {
      bytes: Array.from(bytes),
    });
  }

  const { invoke } = await import('@tauri-apps/api/core');
  return invoke('print_pdf', {
    bytes: Array.from(bytes),
  });
}

