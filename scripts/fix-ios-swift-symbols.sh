#!/usr/bin/env bash
#
# Naprawia linkowanie aplikacji iOS na Xcode 26/27.
#
# PROBLEM
# Xcode 26/27 zmienia sposób eksportowania symboli `@_cdecl` w statycznych
# bibliotekach Swift: zamiast symboli globalnych (`T` w `nm`) powstają
# lokalne (`t`). Warstwa łącząca Swift i Rust w Tauri (`swift-rs`) próbuje to
# naprawić, ale jej filtr obejmuje wyłącznie moduł o nazwie pakietu —
# w archiwum `libTauri.a` trafia więc tylko `_register_plugin` z `Tauri.o`,
# a funkcje z `SwiftRs.o` (`_release_object`, `_retain_object`,
# `_string_from_bytes`) zostają lokalne. Linker kończy błędem:
#   "Undefined symbols for architecture arm64: _release_object, ..."
#
# ROZWIĄZANIE
# Po zbudowaniu pakietów Swift promujemy wszystkie pozostałe symbole `@_cdecl`
# do globalnych za pomocą `llvm-objcopy` z komponentu `rustup llvm-tools`.
#
# KIEDY URUCHAMIAĆ
#   1. Najpierw `bun run tauri:ios build` (przebudowa pakietów Swift)
#   2. Potem ten skrypt
#   3. Ponownie `bun run tauri:ios build` — teraz się linkuje
#
# Na starszych wersjach Xcode (≤ 15) skrypt nie jest potrzebny: nic nie robi.

set -euo pipefail

TARGET_DIR="${1:-target/aarch64-apple-ios}"
HOST="$(rustc -vV | awk '/^host:/ {print $2}')"
OBJCOPY="$(rustc --print sysroot)/lib/rustlib/${HOST}/bin/llvm-objcopy"

if ! command -v xcrun >/dev/null 2>&1; then
  echo "Ten skrypt działa tylko na macOS." >&2
  exit 0
fi

if [[ ! -x "$OBJCOPY" ]]; then
  echo "Brak llvm-objcopy. Zainstaluj komponent narzędzi:" >&2
  echo "    rustup component add llvm-tools" >&2
  exit 1
fi

# Xcode starsze niż 26 nie mają tego problemu — nie ruszamy nic.
# `xcodebuild -version` wypisujemy do pliku, a nie bezpośrednio do potoku:
# przy `head -1` proces dostaje SIGPIPE, a przy włączonym `pipefail` potok
# zwróciłby niezerowy kod.
XCODE_VERSION="$(xcrun xcodebuild -version 2>/dev/null | sed -n '1s/.* \([0-9][0-9]*\)\..*/\1/p' || true)"
XCODE_MAJOR="${XCODE_VERSION:-0}"
if [ "$XCODE_MAJOR" -lt 26 ]; then
  echo "Xcode ${XCODE_MAJOR} — poprawka nie jest potrzebna."
  exit 0
fi

fixed_total=0
copied_total=0

# Xcode 27 zmienia układ katalogów SwiftPM: rzeczywiste pliki lądują w
# `out/Products/<Konfiguracja>-<platforma>`, a `cargo:rustc-link-search` wskazuje
# na katalog `<konfiguracja>`, który po zakończeniu budowy bywa pusty.
# Dlatego dla każdego archiwum:
#   1. promujemy lokalne symbole `@_cdecl` do globalnych,
#   2. dbamy, by kopia archiwum znalazła się w katalogu, którego szuka linker.
while IFS= read -r archive; do
  # Katalog pakietu to element bezpośrednio pod `swift-rs`, niezależnie od tego,
  # jak głęboko Xcode 27 umieścił archiwum (`out/Products/Release-iphoneos/...`).
  swift_root="$(dirname "$(dirname "$archive")")"
  while [ "$(basename "$swift_root")" != "swift-rs" ]; do
    next="$(dirname "$swift_root")"
    if [ "$next" = "$swift_root" ]; then
      swift_root=""
      break
    fi
    swift_root="$next"
  done
  if [ -z "$swift_root" ]; then
    continue
  fi

  # Nazwa pakietu jest jednoznaczna w nazwie archiwum: libTauri.a -> Tauri.
  archive_name="$(basename "$archive")"
  package_name="${archive_name#lib}"
  package_name="${package_name%.a}"

  # Konfiguracja budowania: linker szuka w `release/` albo `debug/`.
  # Ścieżka przekazana w argumencie bywa pozbawiona nazwy profilu
  # (np. "target/aarch64-apple-ios"), więc sprawdzamy, który katalog istnieje.
  if [ -d "${TARGET_DIR}/release" ]; then
    configuration="release"
  elif [ -d "${TARGET_DIR}/debug" ]; then
    configuration="debug"
  else
    configuration="release"
  fi

  # Symbole lokalne `t`, które wyglądają jak nazwy C: `_nazwa`, bez podwójnego
  # podkreślenia (odszukujemy w ten sposób wyłącznie eksporty `@_cdecl`,
  # a nie symbole wewnętrzne runtime'u Swift typu `__swift_memcpy8_8`).
  # Argumenty objcopy przekazujemy jako tekst i dzielimy słowami — nazwy
  # symboli nie zawierają spacji, a unika to problemów z tablicami w bash 3.2,
  # który jest domyślnym interpreterem w macOS.
  args=""
  count=0
  # `|| true` na końcu: gdy archiwum nie ma żadnych lokalnych symboli,
  # `grep` kończy się kodem 1, co przy `pipefail` przerwałoby skrypt.
  names="$(
    nm "$archive" 2>/dev/null \
      | awk '$2 == "t" { print $3 }' \
      | grep -E '^_[A-Za-z0-9_]+$' \
      | grep -vE '^__' \
      | grep -vE '^_(block_copy_helper|block_destroy_helper)$' \
      | sort -u \
      || true
  )"

  for name in $names; do
    args="${args} --globalize-symbol=${name}"
    count=$((count + 1))
  done

  if [ "$count" -gt 0 ]; then
    # shellcheck disable=SC2086 # podział na słowa jest tu zamierzony
    "$OBJCOPY" $args "$archive"
    fixed_total=$((fixed_total + count))
    echo "  poprawiono ${count} symboli w $(basename "$archive")"
  fi

  # Kopia do katalogu, którego szuka linker (`cargo:rustc-link-search`).
  search_dir="${swift_root}/${package_name}/${configuration}"
  search_file="${search_dir}/lib${package_name}.a"
  if [ ! -f "$search_file" ]; then
    mkdir -p "$search_dir"
    cp "$archive" "$search_file"
    copied_total=$((copied_total + 1))
    echo "  skopiowano lib${package_name}.a do ${configuration}/"
  fi
done < <(find "$TARGET_DIR" -name 'lib*.a' -path '*swift-rs*' 2>/dev/null | sort)

if [ "$fixed_total" -eq 0 ] && [ "$copied_total" -eq 0 ]; then
  echo "Nie znaleziono archiwów Swift do poprawy (albo nie wymagają poprawki)."
else
  echo "Poprawiono ${fixed_total} symboli, skopiowano ${copied_total} archiwów."
  echo "Uruchom ponownie 'bun run tauri:ios build'."
fi
