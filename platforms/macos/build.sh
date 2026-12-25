#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
PROJECT_DIR="$REPO_ROOT"
APP_DIR="$REPO_ROOT/Allo.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
APP_VERSION="$(tr -d '[:space:]' < "$REPO_ROOT/VERSION")"
BUILD_DATE="$(date -u +%Y-%m-%d)"

rm -rf "$APP_DIR" "$PROJECT_DIR/FrenchPhraseWidget.app"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

cat > "$CONTENTS_DIR/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>Allo</string>
  <key>CFBundleIdentifier</key>
  <string>com.kyledefreitas.Allo</string>
  <key>CFBundleName</key>
  <string>Allo</string>
  <key>CFBundleDisplayName</key>
  <string>Allo</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleVersion</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleShortVersionString</key>
  <string>${APP_VERSION}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
PLIST

cat > "$MACOS_DIR/Allo" <<'LAUNCHER'
#!/bin/zsh
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
RES_DIR="$SCRIPT_DIR/../Resources"
SUPPORT_DIR="$HOME/Library/Application Support/Allo"
OLD_SUPPORT_DIR="$HOME/Library/Application Support/FrenchPhraseWidget"
LOGS_DIR="$SUPPORT_DIR/logs"
APP_LOG="$LOGS_DIR/app.log"
CRASH_LOG="$LOGS_DIR/crash.log"
PID_FILE="$SUPPORT_DIR/widget.pid"

# Seamless one-time migration from FrenchPhraseWidget -> Allo
if [[ ! -d "$SUPPORT_DIR" ]] && [[ -d "$OLD_SUPPORT_DIR" ]]; then
  mkdir -p "$SUPPORT_DIR"
  [[ -f "$OLD_SUPPORT_DIR/prefs.json" ]] && cp "$OLD_SUPPORT_DIR/prefs.json" "$SUPPORT_DIR/prefs.json" && chmod 600 "$SUPPORT_DIR/prefs.json"
  [[ -f "$OLD_SUPPORT_DIR/telemetry.json" ]] && cp "$OLD_SUPPORT_DIR/telemetry.json" "$SUPPORT_DIR/telemetry.json"
fi

mkdir -p "$SUPPORT_DIR" "$LOGS_DIR"

# Rotate app.log if larger than 512 KB
if [[ -f "$APP_LOG" ]]; then
  LOG_SIZE=$(stat -f%z "$APP_LOG" 2>/dev/null || echo 0)
  if (( LOG_SIZE > 524288 )); then
    mv "$APP_LOG" "$LOGS_DIR/app.log.1"
  fi
fi

# Stop any prior instance cleanly
if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ -n "$OLD_PID" ]] && ps -p "$OLD_PID" -o command= 2>/dev/null | grep -q "Allo"; then
    kill "$OLD_PID" 2>/dev/null || true
    sleep 0.3
  fi
fi

echo "$$" > "$PID_FILE"
TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "=== Launch $TS launcher_pid=$$ ===" >> "$APP_LOG"

CHILD_PID=""
cleanup() {
  if [[ -n "$CHILD_PID" ]] && kill -0 "$CHILD_PID" 2>/dev/null; then
    kill "$CHILD_PID" 2>/dev/null || true
    wait "$CHILD_PID" 2>/dev/null || true
  fi
  exit 0
}
trap cleanup TERM INT

/usr/bin/osascript -l JavaScript "$RES_DIR/widget.js" "$RES_DIR/phrases.json" "$RES_DIR/app.html" >> "$APP_LOG" 2>&1 &
CHILD_PID=$!
wait "$CHILD_PID"
EXIT_CODE=$?

if [[ $EXIT_CODE -ne 0 ]]; then
  END_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "=== CRASH/EXIT code=$EXIT_CODE child_pid=$CHILD_PID at $END_TS ===" >> "$APP_LOG"
  echo "=== CRASH/EXIT code=$EXIT_CODE child_pid=$CHILD_PID at $END_TS ===" >> "$CRASH_LOG"
  sleep 1
  for ips in $(ls -t "$HOME/Library/Logs/DiagnosticReports"/osascript-*.ips 2>/dev/null | head -n 3); do
    if grep -q "\"pid\" : $CHILD_PID" "$ips" 2>/dev/null; then
      cp "$ips" "$LOGS_DIR/" 2>/dev/null || true
      echo "Archived crash report: $(basename "$ips")" >> "$CRASH_LOG"
    fi
  done
fi
exit $EXIT_CODE
LAUNCHER

chmod +x "$MACOS_DIR/Allo"
cp "$SCRIPT_DIR/src/widget.js" "$RESOURCES_DIR/widget.js"
cp "$SCRIPT_DIR/src/app.html" "$RESOURCES_DIR/app.html"
cp "$REPO_ROOT/shared/data/phrases.json" "$RESOURCES_DIR/phrases.json"
cp "$REPO_ROOT/platforms/ios/scriptable/Allo.js" "$RESOURCES_DIR/Allo-iPad.js"
if [[ -f "$REPO_ROOT/shared/assets/AppIcon.icns" ]]; then
  cp "$REPO_ROOT/shared/assets/AppIcon.icns" "$RESOURCES_DIR/AppIcon.icns"
fi
if [[ -f "$REPO_ROOT/shared/assets/allo-icon-128.png" ]]; then
  cp "$REPO_ROOT/shared/assets/allo-icon-128.png" "$RESOURCES_DIR/allo-icon.png"
fi
printf '{"version":"%s","buildDate":"%s"}\n' "$APP_VERSION" "$BUILD_DATE" > "$RESOURCES_DIR/version.json"

plutil -lint "$CONTENTS_DIR/Info.plist"
echo "Built $APP_DIR (v$APP_VERSION)"

if [[ "${1:-}" == "--install" ]]; then
  rm -rf "/Applications/Allo.app" "/Applications/FrenchPhraseWidget.app"
  cp -R "$APP_DIR" "/Applications/Allo.app"
  touch "/Applications/Allo.app"
  echo "Installed to /Applications/Allo.app"
fi
