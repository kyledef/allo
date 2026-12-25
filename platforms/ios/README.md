# Allo — iOS & iPadOS

## Zero-Cost Setup Today (Scriptable)

[`scriptable/Allo.js`](scriptable/Allo.js) runs as a real Home Screen widget on both **iPhone (iOS)** and **iPad (iPadOS)** using the free **Scriptable** app — no Xcode or Apple Developer account required.

1. Install **Scriptable** from the App Store.
2. Open Scriptable **Settings → File Bookmarks → +**, select **`iCloud Drive/Allo`**, and name it **`Allo`**.
3. Open `Allo-iPad.js` from `iCloud Drive/Allo` in Scriptable.
4. Add a **Scriptable** widget (Small, Medium, or Large) to your Home Screen and choose **`Allo`**.

## Local Platform Capabilities
- **TTS:** uses native iOS/iPadOS `Speech.speak(...)` (free, offline).
- **LLM:** iOS cannot run Ollama locally, so future interactive Practice uses **`gemini-flash-lite-latest`** with the exact same [`shared/prompts/coaching-guidelines.md`](../../shared/prompts/coaching-guidelines.md) contract.

## Future Native Path
- Universal **SwiftUI + WidgetKit** target consuming `shared/data/phrases.json`, `shared/prompts/`, and `shared/assets/`.
