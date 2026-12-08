#!/usr/bin/env bash
#
# Buduje aplikację iOS (Tauri) z pominięciem znanych problemów narzędzi
# na Xcode 26/27.
#
# PROBLEM
# Xcode 26/27 wprowadza dwa regresje w kompilacji aplikacji iOS w Tauri:
#
#   1. Symboly `@_cdecl` w statycznych bibliotekach Swift stają się lokalne
#      (`t` w `nm`) zamiast globalnych (`T`). Warstwa łącząca Swift i Rust
#      (`swift-rs`) próbuje to naprawić, ale jej filtr obejmuje tylko moduł
#      o nazwie pakietu, więc w `libTauri.a` naprawia jedynie `_register_plugin`,
#      a `_release_object`, `_retain_object`, `_string_from_bytes` zostają
#      lokalne.
#
#   2. SwiftPM zmienia układ katalogów: archiwa lądują w
#      `out/Products/<Konfiguracja>-<platforma>`, a `cargo:rustc-link-search`
#      wskazuje na katalog `<konfiguracja>`, który po budowie bywa pusty.
#      Dodatkowo `cargo:rustc-link-lib=static=…` z build scriptów wtyczek nie
#      dociera do finalnego linkowania, więc archiwum w ogóle nie jest
#      przekazywane linkerowi.
#
# ROZWIĄZANIE
#   Krok 1: budowa pakietów Swift (kompilacja zakończy się błędem linkowania —
#           to normalne i oznacza, że pakiety są już gotowe).
#   Krok 2: promowanie symboli `@_cdecl` do globalnych + skopiowanie archiwów
#           do katalogów, których szuka linker.
#   Krok 3: ponowna budowa z jawnymi flagami `-L` / `-l` dla archiwów Swift.
#
# URUCHOMIENIE
#   scripts/build-ios.sh                      # kompilacja aplikacji iOS
#   scripts/build-ios.sh --simulator          # na symulator zamiast urządzenia
#
# Na Xcode ≤ 15 skrypt nie jest potrzebny i samo `bun run tauri:ios build`
# powinno zadziałać.

set -euo pipefail

cd "$(dirname "$0")/.."

TARGET="aarch64-apple-ios"
PROFILE="release"
CLIP_ARGS="--no-sign"

if [ "${1:-}" = "--simulator" ]; then
  TARGET="aarch64-apple-ios-sim"
fi

HOST="$(rustc -vV | awk '/^host:/ {print $2}')"
OBJCOPY="$(rustc --print sysroot)/lib/rustlib/${HOST}/bin/llvm-objcopy"
TARGET_DIR="src-tauri/target/${TARGET}"

if ! command -v xcrun >/dev/null 2>&1; then
  echo "Ten skrypt działa tylko na macOS." >&2
  exit 1
fi

XCODE_VERSION="$(xcrun xcodebuild -version 2>/dev/null | sed -n '1s/.* \([0-9][0-9]*\)\..*/\1/p' || true)"
XCODE_MAJOR="${XCODE_VERSION:-0}"

if [ "$XCODE_MAJOR" -lt 26 ]; then
  echo "Xcode ${XCODE_MAJOR}: brak znanych problemów, budujemy bez poprawek."
  exec bun run tauri:ios build ${CLIP_ARGS}
fi

if [ ! -x "$OBJCOPY" ]; then
  echo "Brak llvm-objcopy — instalujemy komponent narzędzi Rust..." >&2
  rustup component add llvm-tools
fi

CARGO_PROFILE_DIR="${PROFILE}"

echo "==> Krok 1/3: przygotowanie pakietów Swift"
# Błąd linkowania jest tu oczekiwany — chodzi o to, by pakiety Swift
# zostały skompilowane i zapisane na dysku.
bun run tauri:ios build ${CLIP_ARGS} >/tmp/tauri-ios-step1.log 2>&1 || true

if [ ! -d "${TARGET_DIR}/${CARGO_PROFILE_DIR}" ]; then
  echo "Krok 1 nie wygenerował katalogu ${TARGET_DIR}/${CARGO_PROFILE_DIR}." >&2
  echo "Pełny log: /tmp/tauri-ios-step1.log" >&2
  tail -20 /tmp/tauri-ios-step1.log >&2 || true
  exit 1
fi

echo "==> Krok 2/3: naprawa symboli Swift i układu archiwów"
scripts/fix-ios-swift-symbols.sh "$TARGET_DIR"

echo "==> Krok 3/3: zbieranie flag linkowania archiwów Swift"
# Flagi odtwarzamy z build scriptów: każdy z nich zna katalog wyszukiwania
# (`cargo:rustc-link-search=native=…`) oraz nazwę archiwum
# (`cargo:rustc-link-lib=static=…`).
RUSTFLAGS=""
while IFS= read -r output_file; do
  lib="$(grep -oE 'rustc-link-lib=static=.*' "$output_file" | head -1 | sed 's/.*=//' || true)"
  search="$(grep -oE 'rustc-link-search=native=.*swift-rs.*' "$output_file" | head -1 | sed 's/.*=//' || true)"
  if [ -n "$lib" ] && [ -n "$search" ] && [ -f "${search}/lib${lib}.a" ]; then
    RUSTFLAGS="${RUSTFLAGS} -L native=${search} -l ${lib}"
  fi
done < <(find "${TARGET_DIR}/${CARGO_PROFILE_DIR}/build" -name output -path '*tauri*' | sort)

if [ -z "$RUSTFLAGS" ]; then
  echo "Nie znaleziono archiwów Swift do podlinkowania." >&2
  echo "Pełny log: /tmp/tauri-ios-step1.log" >&2
  exit 1
fi

echo "    podlinkowano $(echo "$RUSTFLAGS" | grep -o '\-l ' | wc -l | tr -d ' ') archiwów"

export RUSTFLAGS
bun run tauri:ios build ${CLIP_ARGS}

echo
echo "Gotowe. Artefakty:"
find src-tauri/gen/apple -maxdepth 4 -name "*.app" -path "*Release-iphoneos*" 2>/dev/null || \
  find src-tauri/gen/apple -maxdepth 5 -name "*.app" 2>/dev/null || \
  echo "  (sprawdź katalog src-tauri/gen/apple)"