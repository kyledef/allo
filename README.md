# French Phrase Companion (Montreal & Immersion)

A lightweight, standalone macOS desktop widget and full companion app built with AppKit, `WKWebView`, and JXA (`osascript -l JavaScript`) — no Xcode or third-party installs required.

Designed for an English-speaking parent keeping up with a daughter in French immersion and everyday life in Montreal, using the built-in **`Amélie` (`fr_CA`)** Québec French voice.

## Project Location

Source repository: `~/Development/frenchphrasewidget`
Installed app: `/Applications/FrenchPhraseWidget.app`

## Build & Install

Bump the version in [`VERSION`](VERSION) if desired, then rebuild and install to `/Applications`:

```zsh
./build.sh --install
```

To build locally without copying to `/Applications`:

```zsh
./build.sh
```

## Launch

Open **`/Applications/FrenchPhraseWidget.app`** from Finder/Spotlight, or run:

```zsh
open /Applications/FrenchPhraseWidget.app
```

A LaunchAgent (`~/Library/LaunchAgents/com.kyledefreitas.FrenchPhraseWidget.plist`) starts the app automatically on login. To disable auto-start:

```zsh
launchctl bootout gui/$(id -u)/com.kyledefreitas.FrenchPhraseWidget
```

## Desktop Widget

- **Click anywhere on the card** (or the clock/history icon in the top-right header) to open the **Full Companion App**.
- **Drag the card** to reposition it — your location is saved automatically.
- **Speaker icon**: hear the phrase spoken in Québec French (`Amélie`, `fr_CA`).
- **Refresh icon**: show the next random phrase from a shuffle bag (never repeats until the deck cycles).
- **Right-click the card** or click the **speech-bubble icon in the menu bar** for quick controls (`Open French Companion`, `Next Phrase`, `Listen in French`, `Copy Phrase`, `Keep on Desktop` vs. `Float Above Windows`, `Auto-Rotate`, `Reset Position`, `Edit Phrases…`, `Reload Phrases`, `Open Logs Folder…`, `Version`, `Quit`).

## Full Companion App

- **History**: see the phrase currently on your desktop plus a chronological log of previously shown phrases with timestamps, Montreal notes, **Listen**, **Slow (0.75×)**, **Show on Widget**, **Favorite**, and **Open in Gemini**.
- **All Phrases**: browse and search all **60 curated phrases** across *At Home*, *After School*, *Play & Feelings*, *Montreal Outings*, and *Everyday Social*, plus *Favorites* and *My Custom* phrases.
- **Ask Gemini ("How do I say…?")**: ask how to say anything to your daughter or out in Montreal and get natural Québec French, English-friendly phonetics, a cultural note, and a likely reply — then save it straight into your widget rotation.
  - **Built-in API mode**: paste a free Gemini API key (from [aistudio.google.com/apikey](https://aistudio.google.com/apikey)) in **Settings**. Your key is stored locally with `0600` permissions and passed to `curl` via stdin (never visible in process arguments).
  - **No-key fallback**: click **Open in Gemini ↗** anytime to copy a tailored Montreal & parent–daughter prompt and open Gemini in your browser.
- **Settings**: Gemini API key & model selector, voice switcher (**Amélie `fr_CA`** / **Thomas `fr_FR`**), rotation speed, desktop vs. floating mode, Reset Position, and **Diagnostics & Crash Logs**.

## iCloud Sync & iPad Widget (Scriptable)

Shared data (`phrases.json`, `history.json`, `custom_phrases.json`, `favorites.json`) and the iPad widget script (`FrenchPhraseWidget-iPad.js`) automatically sync via **`iCloud Drive/FrenchPhraseWidget`**. Window position, voice, and Gemini API keys stay local per Mac.

To put the widget on your iPad (free, no Xcode required):
1. Install **Scriptable** from the iPad App Store.
2. In Scriptable **Settings → File Bookmarks → +**, select `iCloud Drive/FrenchPhraseWidget` and name it **`FrenchPhraseWidget`**.
3. Open `FrenchPhraseWidget-iPad.js` from that folder in Scriptable (import/share it into Scriptable), then add a **Scriptable** widget to your iPad Home Screen and pick `FrenchPhraseWidget`.

## Local Data & Logs

Stored in `~/Library/Application Support/FrenchPhraseWidget/`:
- `prefs.json` (`0600` permissions — position, mode, rotation interval, voice, Gemini settings)
- `history.json` (up to 150 most recent shown phrases)
- `custom_phrases.json` (phrases saved from Gemini)
- `favorites.json` (favorited phrase IDs)
- `logs/app.log`, `logs/crash.log`, and archived `osascript-*.ips` crash reports
- `widget.pid` (single-instance guard)
