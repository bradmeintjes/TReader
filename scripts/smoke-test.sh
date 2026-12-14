#!/usr/bin/env bash
# Install the APK on a running emulator, launch it, and check that the library screen
# renders without a crash. Saves a screenshot, UI dump and log in smoke/.
set -euo pipefail
apk="$1"
pkg=io.github.bradmeintjes.treader
mkdir -p smoke

adb wait-for-device
adb install -r "$apk"
adb logcat -c
adb shell am start -W -n "$pkg/.MainActivity"

found=""
for _ in $(seq 1 30); do
  sleep 2
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb pull /sdcard/ui.xml smoke/ui.xml >/dev/null 2>&1 || true
  # The library is up and the demo books were added on first launch.
  if grep -q 'Search' smoke/ui.xml 2>/dev/null && grep -q 'Pride and Prejudice' smoke/ui.xml 2>/dev/null; then
    found=yes; break
  fi
done

adb exec-out screencap -p > smoke/screen.png || true
adb logcat -d > smoke/logcat.txt || true

if ! adb shell pidof "$pkg" >/dev/null; then
  echo "::error::TReader is not running after launch"; exit 1
fi
if grep -q "FATAL EXCEPTION" smoke/logcat.txt; then
  echo "::error::Crash in logcat"; grep -A 20 "FATAL EXCEPTION" smoke/logcat.txt; exit 1
fi
if [[ -z "$found" ]]; then
  echo "::error::Library did not render with the demo books"
  grep -o 'text="[^"]*"\|content-desc="[^"]*"' smoke/ui.xml | grep -v '=""' | head -40 || true
  exit 1
fi
echo "Smoke test passed"
