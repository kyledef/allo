# AGENTS.md — Working on Allo

This guide gives coding agents the exact layout, commands, and platform invariants for **Allo** (`https://github.com/kyledef/allo`).

## Repo Layout
- `VERSION` — single source of truth for semver (stamped into `Info.plist` and `version.json`).
- `build.sh` — root wrapper calling `platforms/macos/build.sh "$@"`.
- `shared/` — platform-agnostic assets & contracts:
  - `data/phrases.json` — 100 curated everyday French immersion phrases.
  - `prompts/coaching-guidelines.md` — default coaching guidelines & JSON schema.
  - `pricing/models.json` — public Gemini API pricing table & rolling aliases.
  - `schemas/sync-schemas.md` — shared file schemas.
  - `assets/` — `AppIcon.icns`, `allo-icon-1024.png`, `allo-icon-128.png`.
- `platforms/macos/` — `build.sh`, `src/widget.js` (AppKit + JXA host), `src/app.html` (`WKWebView` UI).
- `platforms/ios/` — `scriptable/Allo.js` (iPhone/iPad Home Screen widget).
- `platforms/android/` — setup guide & future native Kotlin/Glance target.

## Common Commands
```zsh
./build.sh --install    # Build Allo.app and install to /Applications/Allo.app
./build.sh              # Build locally only (outputs ./Allo.app)

# Run headless self-test
/usr/bin/osascript -l JavaScript \
  /Applications/Allo.app/Contents/Resources/widget.js \
  /Applications/Allo.app/Contents/Resources/phrases.json \
  /Applications/Allo.app/Contents/Resources/app.html \
  --self-test

# Restart installed app
OLD_PID="$(cat "$HOME/Library/Application Support/Allo/widget.pid" 2>/dev/null || true)"
[[ -n "$OLD_PID" ]] && kill "$OLD_PID" 2>/dev/null || true
sleep 0.4
open /Applications/Allo.app
```

## Critical JXA / AppKit Invariants (Do Not Break)
1. **Never pass JS `null` to ObjC methods expecting `nil`** — use `$()` (or valid `NSURL`).
2. **Never dot-assign `CGColor` on `CALayer`** — use `layer.setBorderColor($.CGColorCreateGenericGray(...))`.
3. **Never pass a JXA proxy to `WKWebView.evaluateJavaScriptCompletionHandler`** — always use `evalInWebView(js)` via `NSInvocation` leaving arg 3 unset (otherwise `SIGABRT`).
4. **Never compare ObjC proxy objects with `===` / `!==`** — use `task.processIdentifier` for `NSTask` and `.isEqual(win)` for `NSWindow`.
5. **Always set `panel.hidesOnDeactivate = false`** on `NSPanel`.
6. **Never share one `NSMenu` instance** between `statusItem.menu` and `effectView.menu`.
7. **Always keep `app.mainMenu` with an Edit submenu** so Cmd+C / Cmd+V / Cmd+A work in `WKWebView`.
8. **Secrets hygiene:** keep `prefs.json` at `chmod 600`, pass `x-goog-api-key` to `curl` via stdin `--config -`, never log raw API keys, never commit `prefs.json` or `.ips`/`.log` files.
9. **Language standard:** Always teach **Standard French** (not Québec/Montreal dialect or regional slang), even though the app name **Allo** has a friendly Canadian touch.
10. **Always bump `VERSION`** on meaningful changes, verify with `--self-test`, check `~/Library/Application Support/Allo/logs/app.log`, and commit cleanly.
