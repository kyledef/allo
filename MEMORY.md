# MEMORY.md — Allo Design Decisions & History

Concise institutional memory so future sessions can pick up seamlessly without re-investigating solved problems.

## Product Purpose
**Allo** is a lightweight desktop widget + companion app built for a Canadian English-speaking parent keeping up with a daughter in French immersion. We use the Canadian-flavored name **Allo**, while focusing on **Standard French** (not Québec/Montreal dialect or regional slang).

## Key Architectural Decisions
- **macOS Zero-Dependency Stack (JXA + AppKit + `WKWebView`):** No Xcode or third-party runtimes required on the Mac; self-contained `.app` bundle installed to `/Applications/Allo.app` with LaunchAgent `~/Library/LaunchAgents/com.kyledefreitas.Allo.plist`.
- **Voice (`fr_FR` / `fr_CA`):** Uses macOS built-in speech via `/usr/bin/say` (free, offline), with **Slow** (`-r 135`). Always speaks actual French text, never the English phonetic string.
- **100-Phrase Curated Database + Guideline-Driven Practice:** Rather than relying on LLMs for static phrases, `shared/data/phrases.json` holds 100 vetted phrases across 8 categories. The LLM is reserved for **conversational Practice** guided by editable coaching rules, rendered as **tap-first multiple-choice cards (`A`/`B`/`C`)**.
- **Local-First Hybrid LLM (`auto` mode):** Defaults to **Local Ollama** (`gemma4:26b-nvfp4`, `$0`, private) and automatically falls back to **`gemini-flash-lite-latest`** (rolling alias, lowest cloud cost) if Ollama is down or errors. Every local bubble also has a **✨ Try with Gemini** override. `qwen3:1.7b` was removed after testing showed weak phonetics and role flips.
- **Sync Strategy:** Shared JSON files sync via **`iCloud Drive/Allo/`** (best for macOS + iOS/iPadOS Scriptable widgets). Per-Mac settings (`prefs.json`), telemetry, and logs stay local in `~/Library/Application Support/Allo/`.
- **Usage, Streaks & Telemetry:**
  - `usage.json` tracks token counts, local cost saved (benchmarked against `gemini-flash-lite-latest`), and Gemini cost spent, with 24h/7d/30d/3m/All filters and 90-day pruning.
  - `tracker.json` uses local `YYYY-MM-DD` keys for daily read streaks.
  - `feedback.json` stores 👍/👎 ratings by source and category (downvoted phrases are skipped in widget rotation).
  - `telemetry.json` records `app_startup`, `icloud_sync`, `companion_open`, `speech_launch`, `ollama_models`, `llm_local` (with load vs. gen breakdown), and `llm_gemini`.

## Resolved Bugs (Remember!)
- **`WKWebView` `SIGABRT` (`v2.0`):** Fixed by calling `evaluateJavaScript:completionHandler:` via `NSInvocation` with nil block pointer.
- **Hung Practice Loader (`v2.7.0`):** `task !== activeGeminiTask` was always `true` in JXA because `notification.object` returns a fresh JS wrapper; fixed by comparing `processIdentifier`.
- **`gemini-2.5-flash` 404 (`v2.3.0`):** Deprecated for new keys; migrated to rolling `-latest` aliases (`gemini-flash-lite-latest` default in `v2.3.1`).
- **Renamed `FrenchPhraseWidget` → `Allo` (`v2.8.0`):** Auto-migrates `prefs.json`, `telemetry.json`, and `iCloud Drive/FrenchPhraseWidget/` seamlessly.
