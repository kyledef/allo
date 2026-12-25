# Allo — Cross-Platform Sync & Storage Schemas

Shared files live in **`iCloud Drive/Allo/`** (macOS / iOS / iPadOS) or **`Google Drive/My Drive/Allo/`** (optional Android bridge).

| File | Scope | Description |
| :--- | :--- | :--- |
| `phrases.json` | Shared | 100 curated Québec/Montreal & immersion phrases (`id`, `french`, `phonetic`, `english`, `category`, `note`) |
| `custom_phrases.json` | Shared | User-saved phrases from Practice conversations |
| `history.json` | Shared | Up to 150 most recently shown phrases with `shownAt` ISO timestamps |
| `favorites.json` | Shared | Array of favorited phrase `id` strings |
| `tracker.json` | Shared | `{ readDates: ["YYYY-MM-DD"], readTodayIds: { date: [ids] }, bestStreak: number }` |
| `feedback.json` | Shared | Map of `id -> { id, vote: "up"|"down", source, model, category, french, ts }` |
| `usage.json` | Shared | Lifetime `totals` + detailed `events` (auto-pruned after 90 days) |
| `prefs.json` | Local per device (`0600`) | Window position, refresh schedule, voice, AI provider, API key (never committed or synced) |
| `telemetry.json` | Local per device | Rolling 300 timing samples (`app_startup`, `icloud_sync`, `llm_local`, `llm_gemini`, etc.) |
| `logs/app.log` | Local per device | Structured logs & redacted stderr; rotates at 512 KB |
| `logs/metrics.jsonl` | Local per device | Append-only JSON Lines (`type: "perf" | "usage"`) for long-term mining with `jq`, DuckDB, or pandas |
| `logs/crash.log` | Local per device | Non-zero exit records + archived `osascript-*.ips` crash reports |
