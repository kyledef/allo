<p align="center">
  <img src="assets/allo-icon-128.png" alt="Allo" width="84" height="84" />
</p>

# Allo

Repository: [github.com/kyledef/allo](https://github.com/kyledef/allo)

A lightweight, standalone macOS desktop widget and full companion app built with AppKit, `WKWebView`, and JXA (`osascript -l JavaScript`) — no Xcode or third-party installs required.

Designed for an English-speaking parent keeping up with a daughter in French immersion and everyday life in Montreal, using the built-in **`Amélie` (`fr_CA`)** Québec French voice.

## Project Location

Source repository: `~/Development/frenchphrasewidget`
Installed app: `/Applications/Allo.app`

## Build & Install

Bump the version in [`VERSION`](VERSION) if desired, then rebuild and install to `/Applications`:

```zsh
./build.sh --install
```

## Launch

Open **`/Applications/Allo.app`** from Finder/Spotlight, or run:

```zsh
open /Applications/Allo.app
```

A LaunchAgent (`~/Library/LaunchAgents/com.kyledefreitas.Allo.plist`) starts Allo automatically on login. To disable auto-start:

```zsh
launchctl bootout gui/$(id -u)/com.kyledefreitas.Allo
```

## Features

- **Desktop Widget:** category badge, Québec French phrase, English-friendly phonetics, English translation, **Mark Read** streak button, **Copy** button, **👍 / 👎** utility buttons, **Listen (`Amélie`, `fr_CA`)**, **Next**, and **Open History**.
- **History & All Phrases:** search, pagination (10/25/50 per page), 100 curated phrases across 8 categories, Favorites, and My Custom phrases.
- **Practice (Tap-First Multiple Choice):** local-first **Ollama (`gemma4:26b-nvfp4`)** with automatic fallback to **`gemini-flash-lite-latest`**, live step-by-step progress card, tap-to-reply choices with audio preview, and one-click **Try with Gemini**.
- **Stats:** Daily Reading Streak, Utility Feedback Insights (by Source & Category), Performance Telemetry, and Token Usage & Cost (with 24h / 7d / 30d / 3m / All filters and 90-day pruning).
- **Notifications:** configurable macOS banners when the phrase rotates on schedule.

## iCloud Sync & iPad Widget (Scriptable)

Shared data (`phrases.json`, `history.json`, `custom_phrases.json`, `favorites.json`, `usage.json`, `tracker.json`, `feedback.json`) and `Allo-iPad.js` sync via **`iCloud Drive/Allo`**. Per-Mac settings (`prefs.json`), telemetry, and logs stay local in `~/Library/Application Support/Allo/`.

1. Install **Scriptable** from the iPad/iPhone App Store.
2. In Scriptable **Settings → File Bookmarks → +**, select `iCloud Drive/Allo` and name it **`Allo`**.
3. Open `Allo-iPad.js` from that folder in Scriptable, then add a **Scriptable** widget to your Home Screen and pick `Allo`.
