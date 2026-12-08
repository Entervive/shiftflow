#!/usr/bin/env bash
#
# Buduje aplikację Android (Tauri) z poprawnym JDK i SDK.
#
# DLACZEGO TEN SKRYPT
# 1. Gradle w projekcie Tauri nie obsługuje JDK 25 (domyślne JDK na macOS 15+).
#    Bez ustawienia JDK 21 budowa kończy się błędem:
#       "Unsupported class file major version 69"
#    Ten skrypt sam znajduje zainstalowane JDK 21 i eksportuje JAVA_HOME.
# 2. Gradle musi wiedzieć, gdzie jest SDK — zmienna ANDROID_HOME.
# 3. Skrypt po poprawnej budowie przypomina o poprawce w szablonie Gradle
#    (patrz README w tej sekcji), bo `tauri android init` ją kasuje.
#
# URUCHOMIENIE
#   scripts/build-android.sh                  # wersja testowa (APK + AAB)
#   scripts/build-android.sh --apk            # tylko APK
#   scripts/build-android.sh --target aarch64 # tylko jedna architektura
#
# Po poprawnej budowie:
#   adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk

set -euo pipefail

cd "$(dirname "$0")/.."

# --- JDK -------------------------------------------------------------------
# Szukamy JDK 21 w kolejności: zmienna JAVA_HOME, Homebrew, typowe ścieżki.
find_java_home() {
  if [ -n "${JAVA_HOME:-}" ] && [ -x "${JAVA_HOME}/bin/javac" ]; then
    local version
    version="$("${JAVA_HOME}/bin/javac" -version 2>&1 | awk '{print $2}' | cut -d. -f1)"
    if [ "$version" = "21" ]; then
      echo "${JAVA_HOME}"
      return 0
    fi
  fi

  for candidate in \
    /opt/homebrew/opt/openjdk@21 \
    /usr/local/opt/openjdk@21 \
    /Library/Java/JavaVirtualMachines/*/Contents/Home \
    "${HOME}"/Library/Java/JavaVirtualMachines/*/Contents/Home
  do
    [ -x "${candidate}/bin/javac" ] || continue
    local version
    version="$("${candidate}/bin/javac" -version 2>&1 | awk '{print $2}' | cut -d. -f1)"
    if [ "$version" = "21" ]; then
      echo "${candidate}"
      return 0
    fi
  done

  return 1
}

if JAVA_HOME="$(find_java_home)"; then
  export JAVA_HOME
  export PATH="${JAVA_HOME}/bin:${PATH}"
  echo "==> JDK: ${JAVA_HOME}"
else
  echo "Nie znaleziono JDK 21. Zainstaluj je poleceniem:" >&2
  echo "    brew install openjdk@21" >&2
  exit 1
fi

# --- Android SDK -----------------------------------------------------------
if [ -z "${ANDROID_HOME:-}" ]; then
  for candidate in \
    "${ANDROID_HOME:-}" \
    "${HOME}/Library/Android/sdk" \
    "${HOME}/Android/Sdk" \
    "/usr/local/lib/android/sdk"
  do
    if [ -n "${candidate}" ] && [ -d "${candidate}" ]; then
      export ANDROID_HOME="${candidate}"
      break
    fi
  done
fi

if [ -z "${ANDROID_HOME:-}" ]; then
  echo "Nie znaleziono Android SDK. Ustaw ANDROID_HOME albo zainstaluj Android Studio." >&2
  exit 1
fi
export ANDROID_HOME
echo "==> Android SDK: ${ANDROID_HOME}"

# --- Poprawka szablonu Gradle ---------------------------------------------
# `tauri android init` generuje RustPlugin.kt bez ustawienia `projectDir`,
# którego wymaga BuildTask (@Input). Bez tego Gradle przerywa budowę komunikatem:
#   "In plugin 'rust' type 'BuildTask' property 'projectDir' doesn't have a configured value."
RUST_PLUGIN="src-tauri/gen/android/buildSrc/src/main/java/pl/mspdion/grafik/kotlin/RustPlugin.kt"
if [ -f "$RUST_PLUGIN" ] && ! grep -q "projectDir = project.projectDir.absolutePath" "$RUST_PLUGIN"; then
  echo "==> Dodajemy brakujące ustawienie projectDir w szablonie Gradle"
  python3 - "$RUST_PLUGIN" <<'PY'
import sys, re

path = sys.argv[1]
with open(path, encoding="utf-8") as handle:
    source = handle.read()

anchor = "rootDirRel = config.rootDirRel"
if anchor not in source:
    sys.exit("Nie znaleziono miejsca do wstawienia poprawki w RustPlugin.kt")

patch = anchor + """
                        // BuildTask.projectDir jest wymaganym @Input, a szablon
                        // go nie ustawia — bez poniższej linii Gradle 8.14
                        // przerywa konfigurację błędem braku wartości.
                        projectDir = project.projectDir.absolutePath"""

with open(path, "w", encoding="utf-8") as handle:
    handle.write(source.replace(anchor, patch, 1))
print("    poprawiono", path)
PY
fi

# --- Budowanie -------------------------------------------------------------
echo "==> Budowanie aplikacji Android"
bun run tauri:android build "$@"

echo
echo "Gotowe:"
find src-tauri/gen/android/app/build/outputs \
  \( -name '*.apk' -o -name '*.aab' \) -newermt '-1 hour' 2>/dev/null \
  | grep -v intermediates || echo "  (sprawdź src-tauri/gen/android/app/build/outputs)"