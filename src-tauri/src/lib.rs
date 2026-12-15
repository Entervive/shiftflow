use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

/// Zamienia napis zwrócony przez selektor plików na ścieżkę systemu plików.
///
/// Na iOS `tauri-plugin-dialog` zwraca w polu `file` obiekt `URL`, który do
/// JavaScript trafia jako pełny adres `file:///Users/…/Moje%20pliki/grafik.ics`.
/// Przekazanie takiego napisu bezpośrednio do `fs::write` kończy się błędem
/// ENOENT (`os error 2`), bo system szuka pliku o nazwie „file:///…".
/// Android i desktop zwracają zwykłą ścieżkę, dla których ta funkcja nic nie zmienia.
fn normalize_path(raw: &str) -> String {
    let trimmed = raw.trim();

    // Schemat `file://`. Ścieżka zaczyna się wtedy od trzech ukośników,
    // więc obcinamy tylko sam schemat, nie jeden ze znaków separatora.
    let without_scheme = trimmed.strip_prefix("file://").unwrap_or(trimmed);

    percent_decode(without_scheme)
}

/// Dekoduje sekwencje `%XX`, którymi adresy URL kodują spacje i polskie znaki.
fn percent_decode(input: &str) -> String {
    if !input.contains('%') {
        return input.to_string();
    }

    let bytes = input.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut index = 0;

    while index < bytes.len() {
        if bytes[index] == b'%' && index + 2 < bytes.len() {
            let high = (bytes[index + 1] as char).to_digit(16);
            let low = (bytes[index + 2] as char).to_digit(16);
            if let (Some(high), Some(low)) = (high, low) {
                out.push((high * 16 + low) as u8);
                index += 3;
                continue;
            }
        }
        out.push(bytes[index]);
        index += 1;
    }

    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(target_os = "macos")]
unsafe extern "C" {
    /// Ładowanie frameworków w czasie działania (PDFKit wchodzi w skład Quartz).
    fn dlopen(path: *const std::ffi::c_char, mode: std::ffi::c_int) -> *mut std::ffi::c_void;
}

/// Otwiera systemowe okno drukowania macOS dla dostarczonego PDF.
/// Ścieżka główna: PDFView + NSPrintOperation (systemowy panel druku).
/// Jeśli API nie jest dostępne — fallback: otwarcie PDF w Podglądzie (Cmd+P).
/// Zwraca "printed" (okno systemowe) albo "preview" (otwarto w Podglądzie).
#[cfg(target_os = "macos")]
#[tauri::command]
#[allow(unexpected_cfgs)]
fn print_pdf(app: tauri::AppHandle, bytes: Vec<u8>) -> Result<String, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let bytes_clone = bytes.clone();

    let res = app.run_on_main_thread(move || {
        let outcome = (|| -> Result<String, String> {
            unsafe {
                use objc::runtime::{Class, Object};
                use objc::{msg_send, sel, sel_impl};

                // Rozmiary zgodne z ABI CoreGraphics.
                #[derive(Clone, Copy)]
                #[repr(C)]
                struct CGSize {
                    width: f64,
                    height: f64,
                }
                #[derive(Clone, Copy)]
                #[repr(C)]
                struct CGPoint {
                    x: f64,
                    y: f64,
                }
                #[derive(Clone, Copy)]
                #[repr(C)]
                struct CGRect {
                    origin: CGPoint,
                    size: CGSize,
                }

                // Upewnij się, że PDFKit jest załadowany (framework Quartz).
                let quartz = b"/System/Library/Frameworks/Quartz.framework/Quartz\0";
                dlopen(quartz.as_ptr() as *const std::ffi::c_char, 2 /* RTLD_NOW */);

                let data_class = Class::get("NSData").ok_or("Brak Foundation w systemie")?;
                let data: *mut Object = msg_send![
                    data_class,
                    dataWithBytes: bytes_clone.as_ptr() as *const std::ffi::c_void
                    length: bytes_clone.len()
                ];
                if data.is_null() {
                    return Err("Nie udało się przygotować danych PDF do druku".into());
                }

                let pdf_class = Class::get("PDFDocument").ok_or("Brak PDFKit w systemie")?;
                let document: *mut Object = msg_send![pdf_class, alloc];
                let document: *mut Object = msg_send![document, initWithData: data];
                if document.is_null() {
                    return Err("Nie udało się odczytać dokumentu PDF do druku".into());
                }

                // Drukowanie: wykorzystujemy natywną metodę PDFDocument printOperationWithPrintInfo:autoRotate:
                // która zachowuje 100% wektorowości, właściwe strony i nie dzieli dokumentu na sztuczne strony.
                let print_info_class = Class::get("NSPrintInfo").ok_or("Brak AppKit w systemie")?;
                let shared_info: *mut Object = msg_send![print_info_class, sharedPrintInfo];
                let print_info: *mut Object = msg_send![shared_info, copy];
                // W macOS / AppKit bazowy rozmiar papieru NSPrintInfo podaje się w wymiarach standardowych (A4: 595.28 x 841.89 pt).
                // Wywołanie setOrientation: 1 (NSLandscapeOrientation) ustawia układ poziomy (841.89 x 595.28 pt).
                // Kluczowe: NSFitPagination (1usize) zamiast NSAutoPagination (0usize), co gwarantuje
                // wydruk dokładnie 1 strony bez dzielenia na kafelki/ćwiartki (2x2 strony).
                let paper = CGSize { width: 595.28, height: 841.89 };
                let _: () = msg_send![print_info, setPaperSize: paper];
                let _: () = msg_send![print_info, setOrientation: 1usize]; // NSLandscapeOrientation
                let _: () = msg_send![print_info, setHorizontalPagination: 1usize]; // NSFitPagination
                let _: () = msg_send![print_info, setVerticalPagination: 1usize]; // NSFitPagination
                let _: () = msg_send![print_info, setTopMargin: 0.0f64];
                let _: () = msg_send![print_info, setBottomMargin: 0.0f64];
                let _: () = msg_send![print_info, setLeftMargin: 0.0f64];
                let _: () = msg_send![print_info, setRightMargin: 0.0f64];

                // PDFDocument w Apple PDFKit (macOS 10.7+) udostępnia metodę:
                // printOperationForPrintInfo:scalingMode:autoRotate:
                // scalingMode: 0isize (kPDFPrintPageScaleToFit) - gwarantuje wektorowe skalowanie do 1 strony A4 bez ucinania krawędzi!
                let responds_doc_print: bool = msg_send![document, respondsToSelector: sel!(printOperationForPrintInfo:scalingMode:autoRotate:)];
                let mut print_operation: *mut Object = if responds_doc_print {
                    msg_send![document, printOperationForPrintInfo: print_info scalingMode: 0isize autoRotate: true]
                } else {
                    std::ptr::null_mut()
                };

                let mut wrapper_to_release: *mut Object = std::ptr::null_mut();

                if print_operation.is_null() {
                    // Sprawdzamy, czy możemy użyć komponentu PDFView z PDFKit
                    if let Some(view_class) = Class::get("PDFView") {
                        let pdf_view: *mut Object = msg_send![view_class, alloc];
                        let pdf_view: *mut Object = msg_send![pdf_view, initWithFrame: CGRect {
                            origin: CGPoint { x: 0.0, y: 0.0 },
                            size: CGSize { width: 841.89, height: 595.28 },
                        }];
                        if !pdf_view.is_null() {
                            let _: () = msg_send![pdf_view, setDocument: document];
                            let responds_pv: bool = msg_send![pdf_view, respondsToSelector: sel!(printOperationForPrintInfo:scalingMode:autoRotate:)];
                            if responds_pv {
                                print_operation = msg_send![pdf_view, printOperationForPrintInfo: print_info scalingMode: 0isize autoRotate: true];
                            }
                            wrapper_to_release = pdf_view;
                        }
                    }
                }

                if print_operation.is_null() {
                    // Ostateczny fallback: renderujemy strony w orientacji poziomej w wysokiej rozdzielczości (4x)
                    let landscape_page = CGSize { width: 841.89, height: 595.28 };
                    let ns_view_class = Class::get("NSView").ok_or("Brak AppKit w systemie")?;
                    let image_view_class = Class::get("NSImageView").ok_or("Brak AppKit w systemie")?;
                    let page_count: isize = msg_send![document, pageCount];
                    if page_count < 1 {
                        let _: () = msg_send![document, release];
                        let _: () = msg_send![print_info, release];
                        return Err("Dokument PDF nie zawiera stron do druku".into());
                    }

                    let total = CGSize { width: landscape_page.width, height: landscape_page.height * page_count as f64 };
                    let wrapper: *mut Object = msg_send![ns_view_class, alloc];
                    let wrapper: *mut Object = msg_send![wrapper, initWithFrame: CGRect {
                        origin: CGPoint { x: 0.0, y: 0.0 },
                        size: total,
                    }];

                    if !wrapper.is_null() {
                        wrapper_to_release = wrapper;
                        for index in 0..page_count {
                            let page: *mut Object = msg_send![document, pageAtIndex: index];
                            if page.is_null() {
                                continue;
                            }
                            let image: *mut Object = msg_send![page, thumbnailOfSize: CGSize {
                                width: landscape_page.width * 4.0,
                                height: landscape_page.height * 4.0,
                            } forBox: 0isize];
                            if image.is_null() {
                                continue;
                            }
                            let origin_y = landscape_page.height * (page_count - 1 - index) as f64;
                            let image_view: *mut Object = msg_send![image_view_class, alloc];
                            let image_view: *mut Object = msg_send![image_view, initWithFrame: CGRect {
                                origin: CGPoint { x: 0.0, y: origin_y },
                                size: landscape_page,
                            }];
                            if !image_view.is_null() {
                                let _: () = msg_send![image_view, setImage: image];
                                let _: () = msg_send![wrapper, addSubview: image_view];
                                let _: () = msg_send![image_view, release];
                            }
                        }

                        let responds_wrapper: bool = msg_send![wrapper, respondsToSelector: sel!(printOperationWithPrintInfo:)];
                        if responds_wrapper {
                            print_operation = msg_send![wrapper, printOperationWithPrintInfo: print_info];
                        } else if let Some(op_class) = Class::get("NSPrintOperation") {
                            let op: *mut Object = msg_send![op_class, printOperationWithView: wrapper];
                            if !op.is_null() {
                                let _: () = msg_send![op, setPrintInfo: print_info];
                            }
                            print_operation = op;
                        }
                    }
                }

                if !print_operation.is_null() {
                    let _: () = msg_send![print_operation, setShowsPrintPanel: true];
                    let _: () = msg_send![print_operation, runOperation];

                    if !wrapper_to_release.is_null() {
                        let _: () = msg_send![wrapper_to_release, release];
                    }
                    let _: () = msg_send![document, release];
                    let _: () = msg_send![print_info, release];
                    return Ok("printed".into());
                }

                if !wrapper_to_release.is_null() {
                    let _: () = msg_send![wrapper_to_release, release];
                }
                let _: () = msg_send![document, release];
                let _: () = msg_send![print_info, release];

                // Ścieżka fallback: otwórz PDF w Podglądzie (Preview) do wydruku (Cmd+P)
                let stamp = std::time::SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis())
                    .unwrap_or(0);
                let temp_path = std::env::temp_dir().join(format!("shiftflow_print_{stamp}.pdf"));
                fs::write(&temp_path, &bytes_clone).map_err(|error| error.to_string())?;
                let _ = std::process::Command::new("open").arg(&temp_path).spawn();

                Ok("preview".into())
            }
        })();
        let _ = tx.send(outcome);
    });

    if res.is_err() {
        // Fallback: bezpośredni zapis do katalogu tymczasowego i otwarcie podglądu
        let stamp = std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let temp_path = std::env::temp_dir().join(format!("grafik_mspdion_print_{stamp}.pdf"));
        fs::write(&temp_path, &bytes).map_err(|error| error.to_string())?;
        let _ = std::process::Command::new("open").arg(&temp_path).spawn();
        return Ok("preview".into());
    }

    rx.recv().unwrap_or_else(|_| Ok("preview".into()))
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
fn print_pdf(bytes: Vec<u8>) -> Result<String, String> {
    let stamp = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let temp_path = std::env::temp_dir().join(format!("grafik_mspdion_print_{stamp}.pdf"));
    fs::write(&temp_path, &bytes).map_err(|error| error.to_string())?;

    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", &temp_path.to_string_lossy()])
            .spawn();
    }

    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(&temp_path)
            .spawn();
    }

    Ok("preview".into())
}

#[tauri::command]
fn write_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let path = normalize_path(&path);

    // Selektor plików może wskazać katalog, którego jeszcze nie ma (np. nowy
    // folder wybrany na iOS). Bez utworzenia katalogu nadrzędnego zapis
    // zakończyłby się ponownie ENOENT.
    if let Some(parent) = Path::new(&path).parent() {
        if !parent.as_os_str().is_empty() {
            let _ = fs::create_dir_all(parent);
        }
    }

    fs::write(&path, bytes).map_err(|error| error.to_string())
}

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    fs::read_to_string(normalize_path(&path)).map_err(|error| error.to_string())
}

#[derive(serde::Serialize)]
struct ScheduleFileInfo {
    name: String,
    path: String,
    content: String,
    last_modified: u64,
}

/// Zwraca listę plików grafiku (.shiftflow, .grafik, .mspdion) w wybranym folderze.
#[tauri::command]
fn list_schedule_files(path: String) -> Result<Vec<ScheduleFileInfo>, String> {
    let mut out = Vec::new();
    let read_dir = fs::read_dir(normalize_path(&path)).map_err(|error| error.to_string())?;
    for entry in read_dir.flatten() {
        let file_name = entry.file_name().to_string_lossy().to_string();
        let lower = file_name.to_lowercase();
        if !lower.ends_with(".shiftflow") && !lower.ends_with(".grafik") && !lower.ends_with(".mspdion") {
            continue;
        }
        let metadata = match entry.metadata() {
            Ok(meta) => meta,
            Err(_) => continue,
        };
        if !metadata.is_file() {
            continue;
        }
        let content = match fs::read_to_string(entry.path()) {
            Ok(content) => content,
            Err(_) => continue,
        };
        let last_modified = metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis() as u64)
            .unwrap_or(0);
        out.push(ScheduleFileInfo {
            name: file_name,
            path: entry.path().to_string_lossy().to_string(),
            content,
            last_modified,
        });
    }
    Ok(out)
}

#[tauri::command]
fn list_mspdion_files(path: String) -> Result<Vec<ScheduleFileInfo>, String> {
    list_schedule_files(path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    // Wtyczki używane przez aplikację mobilną pracownika. Wszystkie działają
    // również na komputerze, więc rejestrujemy je w jednym miejscu.
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_os::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_notification::init())
    .invoke_handler(tauri::generate_handler![
        write_file,
        read_file,
        list_schedule_files,
        list_mspdion_files,
        print_pdf
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{normalize_path, percent_decode, write_file};

    #[test]
    fn usuwa_schemat_file() {
        // Dokładnie tak zwraca selektor plików na iOS.
        assert_eq!(
            normalize_path("file:///var/mobile/grafik.ics"),
            "/var/mobile/grafik.ics"
        );
    }

    #[test]
    fn dekoduje_znaki_procentowe() {
        assert_eq!(
            normalize_path("file:///var/mobile/Moje%20pliki/grafik%20MSPDION.ics"),
            "/var/mobile/Moje pliki/grafik MSPDION.ics"
        );
        // Polskie znaki w adresie URL.
        assert_eq!(percent_decode("%C5%82"), "ł");
    }

    #[test]
    fn zwykla_sciezka_bez_zmian() {
        assert_eq!(
            normalize_path("/Users/anna/Pobrane/grafik.mspdion"),
            "/Users/anna/Pobrane/grafik.mspdion"
        );
    }

    #[test]
    fn toleruje_otaczające_spacje() {
        assert_eq!(normalize_path("  /tmp/grafik.ics \n"), "/tmp/grafik.ics");
    }

    #[test]
    fn nieprawidlowy_kod_heks_decymalny_zostaje_bez_zmian() {
        // "%ZZ" nie jest poprawną sekwencją — nie wolno gubić znaków.
        assert_eq!(percent_decode("100%ZZ"), "100%ZZ");
        assert_eq!(percent_decode("koniec%"), "koniec%");
    }

    #[test]
    fn zapis_tworzy_brakujacy_katalog() {
        // ENOENT pojawiał się także wtedy, gdy wskazany katalog nie istniał.
        let base = std::env::temp_dir().join(format!("shiftflow-test-{}", std::process::id()));
        let nested = base.join("nowy/folder/grafik.ics");

        write_file(
            nested.to_string_lossy().into_owned(),
            b"test".to_vec(),
        )
        .expect("zapis powinien utworzyc katalogi posrednie");

        assert_eq!(std::fs::read_to_string(&nested).unwrap(), "test");
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn zapis_akceptuje_adres_url_ios() {
        let base = std::env::temp_dir().join(format!("shiftflow-test-url-{}", std::process::id()));
        std::fs::create_dir_all(&base).unwrap();
        let target = base.join("grafik ShiftFlow.ics");
        let as_url = format!("file://{}", target.to_string_lossy().replace(' ', "%20"));

        write_file(as_url, b"test".to_vec()).expect("zapis przez file:// musi dzialac");
        assert!(target.exists());
        let _ = std::fs::remove_dir_all(&base);
    }
}
