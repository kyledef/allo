# Allo — Android

## Zero-Cost Setup Path Today (Folder Sync + Widget)

Because Google Drive on Android does not expose `My Drive` as a local directory directly to widgets:

1. Mirror `My Drive/Allo/` to a local folder on Android using **DriveSync (Autosync for Google Drive)**.
2. Consume `phrases.json` and `custom_phrases.json` from that local folder using a widget tool (e.g., **KWGT**) or a lightweight Kotlin/Glance widget.
3. For interactive Practice on Android, reuse [`shared/prompts/coaching-guidelines.md`](../../shared/prompts/coaching-guidelines.md) with **`gemini-flash-lite-latest`**.

## Local Platform Capabilities
- **TTS:** Android `TextToSpeech` with `Locale.CANADA_FRENCH` (`fr-CA`) — free, offline.
- **Sync Contract:** see [`shared/schemas/sync-schemas.md`](../../shared/schemas/sync-schemas.md).
