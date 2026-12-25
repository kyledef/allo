<p align="center">
  <img src="shared/assets/allo-icon-128.png" alt="Allo" width="84" height="84" />
</p>

# Allo

Repository: [github.com/kyledef/allo](https://github.com/kyledef/allo)

A lightweight, **no-cost**, local-first **Standard French** companion designed for a Canadian English-speaking parent keeping up with a daughter in French immersion. *(We use the friendly Canadian name **Allo**, while focusing strictly on Standard French rather than Québec/Montreal dialect.)*

## Platforms

| Platform | Implementation | Local Capabilities | Sync |
| :--- | :--- | :--- | :--- |
| **macOS** | `platforms/macos/` — AppKit desktop widget + `WKWebView` companion app (`/Applications/Allo.app`) | `Thomas (fr_FR)` / `Amélie (fr_CA)` TTS, **Local Ollama** (`gemma4:26b-nvfp4`) → **`gemini-flash-lite-latest`** fallback | `iCloud Drive/Allo/` |
| **iOS & iPadOS** | `platforms/ios/scriptable/Allo.js` — Scriptable Home Screen widget (free, no Xcode) | Native iOS `Speech.speak` TTS | `iCloud Drive/Allo/` |
| **Android** | `platforms/android/` — DriveSync + widget roadmap | Native Android `fr-CA` TTS | `Google Drive/My Drive/Allo/` |

## Repository Structure

```text
├── VERSION                  # Single source of truth for semver
├── AGENTS.md                # Agentic workflow rules & JXA/AppKit invariants
├── MEMORY.md                # Design decisions, architecture & bug history
├── build.sh                 # Builds & installs Allo.app
├── shared/
│   ├── data/phrases.json    # 100 curated everyday French immersion phrases (8 categories)
│   ├── prompts/             # Default coaching guidelines & JSON schema
│   ├── pricing/models.json  # Public Gemini API pricing & rolling aliases
│   ├── schemas/             # Cross-platform sync & local file schemas
│   └── assets/              # AppIcon.icns, allo-icon-1024.png, allo-icon-128.png
└── platforms/
    ├── macos/               # build.sh + src/widget.js + src/app.html
    ├── ios/                 # Scriptable widget + setup guide
    └── android/             # Zero-cost sync + roadmap
```

## Quick Start (macOS)

```zsh
./build.sh --install
open /Applications/Allo.app
```

A LaunchAgent (`~/Library/LaunchAgents/com.kyledefreitas.Allo.plist`) launches Allo automatically on login.

## Docs for Future Sessions
- [`AGENTS.md`](AGENTS.md) — build/test commands, invariants, and security rules.
- [`MEMORY.md`](MEMORY.md) — architectural rationale and resolved bugs.
- [`shared/schemas/sync-schemas.md`](shared/schemas/sync-schemas.md) — file contracts for Mac, iOS, and Android.
