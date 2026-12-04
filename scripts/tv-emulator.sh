#!/bin/bash
# Android TV emulator test: install the APK, check it is on the TV home screen (LEANBACK_LAUNCHER), then drive it
# with real remote key events (adb keyevent = D-pad / OK / Back from a non-gamepad device) and wait for the game's
# own progress lines in logcat (tag MitbachTV). Screenshots go to tv-shots/.
#   bash scripts/tv-emulator.sh mitbach-balagan.apk
set -uo pipefail
APK="${1:-mitbach-balagan.apk}"
PKG=io.github.israelb014.mitbachbalagan
OUT=tv-shots
mkdir -p "$OUT"
# every adb call has a hard limit: a stalled emulator must fail the test, not hang the job
A() { timeout "${T:-25}" adb "$@"; }
fail() { echo "FAIL: $*"; A logcat -d -s MitbachTV:I chromium:I Capacitor:I AndroidRuntime:E ActivityManager:E | tail -80; A exec-out screencap -p > "$OUT/fail.png"; exit 1; }
shot() { A exec-out screencap -p > "$OUT/$1.png" || echo "  (screenshot $1 timed out)"; }
# wait until a logcat line from the game contains $1 (timeout $2 s)
want() {
  local t=${2:-30}
  for _ in $(seq 1 $((t * 2))); do
    T=10 A logcat -d -s MitbachTV:I | grep -q -- "$1" && { echo "  ok: $1"; return 0; }
    sleep 0.5
  done
  fail "no '$1' within ${t}s"
}
key() { A shell input keyevent "$1" || fail "keyevent $1 timed out (emulator stalled)"; sleep "${2:-0.8}"; }
fresh() { T=10 A logcat -c || true; }

T=300 A wait-for-device
A shell getprop ro.build.characteristics
A shell pm list features | grep -E "leanback|touchscreen" || true
T=240 A install -r -g "$APK" || fail "install failed"
A shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER | grep -q "$PKG" || fail "not on the Android TV home screen (LEANBACK_LAUNCHER)"
echo "  ok: listed on the TV home screen"

fresh
A shell am start -n "$PKG/.MainActivity" >/dev/null
want "tv mode" 120
want "screen lobby" 10
sleep 2; shot 01-title

# title: D-pad moves the focus, Back asks before leaving, "לא" stays
fresh; key DPAD_UP; want "focus BUTTON:settings" 10
fresh; key DPAD_DOWN; want "focus #btn-start" 10
fresh; key BACK; want "exit-confirm" 10; shot 02-exit
key DPAD_CENTER 1.5
A shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | grep -q "$PKG" || fail "the app left the screen after Back + 'לא'"
echo "  ok: Back on the title did not exit"

# character select with the remote: OK -> select, OK joins, right = other chef, OK = ready -> map
fresh; key DPAD_CENTER; want "screen select" 10
shot 03a-select
fresh; key DPAD_CENTER; want "join remote" 20; shot 03-select
key DPAD_RIGHT
fresh; key DPAD_CENTER; want "screen map" 10; shot 04-map

# level 1: OK starts, Back pauses (does not exit), OK resumes
fresh; key DPAD_CENTER; want "screen game" 10
sleep 6; key DPAD_CENTER 0.4; key DPAD_CENTER 0.4; key DPAD_CENTER 0.4; shot 05-game
fresh; key BACK; want "paused" 10; shot 06-pause
A shell dumpsys activity activities | grep -E "mResumedActivity|topResumedActivity" | grep -q "$PKG" || fail "Back in a level closed the app"
fresh; key DPAD_CENTER; want "resumed" 10
echo "Android TV emulator test passed"
