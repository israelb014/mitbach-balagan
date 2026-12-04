#!/bin/bash
# Verify the built APK is a proper Android TV app that still installs on phones:
# leanback launcher entry, a TV banner, and no required touchscreen. Fails the build otherwise.
set -euo pipefail
APK="${1:-mitbach-balagan.apk}"
AAPT="$(ls "${ANDROID_HOME:-$ANDROID_SDK_ROOT}"/build-tools/*/aapt | sort -V | tail -1)"
B="$("$AAPT" dump badging "$APK")"
echo "$B" | grep -E "^(package|application:|launchable-activity|leanback-launchable-activity|uses-feature|uses-feature-not-required)" || true
fail=0
echo "$B" | grep -q "^leanback-launchable-activity:" || { echo "FAIL: no leanback-launchable-activity (LEANBACK_LAUNCHER)"; fail=1; }
echo "$B" | grep -q "^launchable-activity:" || { echo "FAIL: no phone launcher activity"; fail=1; }
echo "$B" | grep -Eq "^application: .*banner='[^']+'" || { echo "FAIL: no android:banner"; fail=1; }
echo "$B" | grep -q "uses-feature-not-required: name='android.hardware.touchscreen'" || { echo "FAIL: touchscreen is not marked required=false"; fail=1; }
if echo "$B" | grep -Eq "^uses-feature: name='android.hardware.touchscreen'"; then echo "FAIL: touchscreen is required"; fail=1; fi
echo "$B" | grep -q "uses-feature-not-required: name='android.software.leanback'" || { echo "FAIL: leanback feature missing"; fail=1; }
[ $fail -eq 0 ] && echo "APK OK: Android TV (leanback + banner) and phones (touchscreen optional)"
exit $fail
