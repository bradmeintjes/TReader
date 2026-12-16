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

# Reader: open the demo book, long-press a word, and check that only TReader's highlight
# toolbar shows, never Android's floating Copy/Share bar on top of it.
center() { # centre of the first node whose attributes match $1
  grep -o "<node [^>]*$1[^>]*>" smoke/ui.xml | head -1 |
    sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p' |
    awk '{ print int(($1+$3)/2), int(($2+$4)/2) }' || true
}
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb pull /sdcard/ui.xml smoke/ui.xml >/dev/null 2>&1 || true; }
# WebView reports an aria-label as text or content-desc depending on the version.
pos="$(center 'content-desc="Pride and Prejudice"')"
[[ -n "$pos" ]] || pos="$(center 'text="Pride and Prejudice"')"
if [[ -z "$pos" ]]; then
  echo "::error::Couldn't find the demo book's cover to open it"
  grep -o '<node [^>]*Pride and Prejudice[^>]*>' smoke/ui.xml | head -5 || true
  exit 1
fi
read -r bx by <<<"$pos"
echo "Opening the demo book at $bx,$by"
adb shell input tap "$bx" "$by"
opened=""
for _ in $(seq 1 15); do
  sleep 2; dump
  if grep -q 'Themes and settings' smoke/ui.xml && ! grep -q 'Opening' smoke/ui.xml; then opened=yes; break; fi
done
if [[ -z "$opened" ]]; then echo "::error::The demo book did not open"; exit 1; fi
echo "Book open; long-pressing text"
sleep 2
size=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1)
w=${size%x*}; h=${size#*x}
toolbar=""
for pct in 40 36 44 50 32; do
  adb shell input swipe $((w * 30 / 100)) $((h * pct / 100)) $((w * 30 / 100)) $((h * pct / 100)) 1200
  sleep 2; dump
  # The floating bar is its own popup window, which a UI dump may leave out. The two
  # selection handles are small popups too (44x22), so only a wide popup counts as the bar.
  wide=$(adb shell dumpsys window windows | grep -A 3 'Window{.*PopupWindow' |
    sed -n 's/.*mAttrs={([^)]*)(\([^x)]*\)x[^)]*).*/\1/p' | awk '$1 !~ /^[0-9]+$/ || $1 > 100' | head -1 || true)
  if grep -q 'floating_toolbar' smoke/ui.xml || [[ -n "$wide" ]]; then
    adb shell dumpsys window windows > smoke/windows.txt || true
    adb exec-out screencap -p > smoke/selection.png || true
    echo "--- popup windows"; grep -n -A 12 'Window{.*PopupWindow' smoke/windows.txt | grep -E 'Window\{|mFrame|frame=|mAttrs|ty=|fl=|isVisible|mViewVisibility|mHasSurface' | head -40 || true
    echo "--- ui nodes"; grep -o '<node [^>]*\(Copy\|Share\|Select all\|floating\)[^>]*>' smoke/ui.xml | head -10 || true
    echo "::error::Android's text selection bar showed over the reader"; exit 1
  fi
  if grep -q 'Look up' smoke/ui.xml; then toolbar=yes; break; fi
  adb shell input tap $((w / 2)) $((h * 15 / 100)); sleep 1
done
adb exec-out screencap -p > smoke/selection.png || true
if [[ -z "$toolbar" ]]; then
  echo "::warning::Long press didn't select text in the reader; the selection bar check was skipped"
else
  echo "Selection shows TReader's toolbar only"
fi
adb logcat -d > smoke/logcat.txt || true
if grep -q "FATAL EXCEPTION" smoke/logcat.txt; then
  echo "::error::Crash in logcat"; grep -A 20 "FATAL EXCEPTION" smoke/logcat.txt; exit 1
fi
echo "Smoke test passed"
