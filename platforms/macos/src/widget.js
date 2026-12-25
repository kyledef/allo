ObjC.import("Cocoa");
ObjC.import("CoreGraphics");
ObjC.import("QuartzCore");
ObjC.import("Foundation");
ObjC.import("WebKit");

function run(argv) {
  var appBootStartMs = Date.now();
  var args = [];
  if (argv && argv.length) {
    for (var i = 0; i < argv.length; i++) {
      args.push(String(argv[i]));
    }
  }

  var selfTest = args.indexOf("--self-test") !== -1;
  var pathArgs = [];
  for (var j = 0; j < args.length; j++) {
    if (args[j] !== "--self-test") {
      pathArgs.push(args[j]);
    }
  }

  var phrasesPath = pathArgs[0] || "./phrases.json";
  var resourcesDir = phrasesPath.substring(0, phrasesPath.lastIndexOf("/")) || ".";
  var appHtmlPath = pathArgs[1] || (resourcesDir + "/app.html");
  var versionJsonPath = resourcesDir + "/version.json";

  // ---- Layout constants ----
  var CARD_WIDTH = 356;
  var PAD_X = 20;
  var PAD_TOP = 18;
  var PAD_BOTTOM = 18;
  var CONTENT_WIDTH = CARD_WIDTH - PAD_X * 2; // 316
  var HEADER_HEIGHT = 24;
  var GAP_HEADER_TO_FRENCH = 10;
  var GAP_FRENCH_TO_PHONETIC = 6;
  var GAP_PHONETIC_TO_DIVIDER = 12;
  var DIVIDER_HEIGHT = 1;
  var GAP_DIVIDER_TO_ENGLISH = 10;
  var GAP_ENGLISH_TO_FOOTER = 10;
  var FOOTER_HEIGHT = 24;
  var MIN_CARD_HEIGHT = 198;
  var DEFAULT_INSET = 28;
  var MAX_HISTORY = 150;
  var INTERVAL_OPTIONS = [
    { label: "Every 5 minutes", minutes: 5 },
    { label: "Every 15 minutes", minutes: 15 },
    { label: "Every 30 minutes", minutes: 30 },
    { label: "Every hour", minutes: 60 },
    { label: "Manual only", minutes: 0 }
  ];

  // ---- App setup ----
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);

  // Minimal Edit mainMenu so Cmd+C / Cmd+V / Cmd+A work inside WKWebView inputs
  var mainMenu = $.NSMenu.alloc.initWithTitle($("Main"));
  var editMenuItem = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Edit"), null, $(""));
  var editMenu = $.NSMenu.alloc.initWithTitle($("Edit"));
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Undo"), "undo:", $("z")));
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Redo"), "redo:", $("Z")));
  editMenu.addItem($.NSMenuItem.separatorItem);
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Cut"), "cut:", $("x")));
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Copy"), "copy:", $("c")));
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Paste"), "paste:", $("v")));
  editMenu.addItem($.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Select All"), "selectAll:", $("a")));
  editMenuItem.submenu = editMenu;
  mainMenu.addItem(editMenuItem);
  app.mainMenu = mainMenu;

  // ---- File helpers (UTF-8 safe via NSString) ----
  var fileManager = $.NSFileManager.defaultManager;
  var homeDir = ObjC.unwrap($.NSHomeDirectory());
  var appSupportDir = homeDir + "/Library/Application Support/Allo";
  var logsDir = appSupportDir + "/logs";
  var logFilePath = logsDir + "/app.log";
  var metricsJsonlPath = logsDir + "/metrics.jsonl";
  var prefsPath = appSupportDir + "/prefs.json";
  var iCloudRoot = homeDir + "/Library/Mobile Documents/com~apple~CloudDocs";
  var iCloudAvailable = Boolean(fileManager.fileExistsAtPath($(iCloudRoot)));
  var syncActive = iCloudAvailable;
  var dataDir = syncActive ? (iCloudRoot + "/Allo") : appSupportDir;
  var oldICloudDir = iCloudRoot + "/FrenchPhraseWidget";
  var historyPath = dataDir + "/history.json";
  var customPhrasesPath = dataDir + "/custom_phrases.json";
  var favoritesPath = dataDir + "/favorites.json";
  var usagePath = dataDir + "/usage.json";
  var trackerPath = dataDir + "/tracker.json";
  var feedbackPath = dataDir + "/feedback.json";
  var telemetryPath = appSupportDir + "/telemetry.json";

  function loadTelemetry() {
    if (selfTest) return [];
    var raw = readTextFile(telemetryPath);
    if (!raw) return [];
    try {
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.slice(0, 300) : [];
    } catch (e) {
      return [];
    }
  }

  var telemetrySamples = loadTelemetry();

  function saveTelemetry() {
    if (selfTest) return;
    try { writeTextFile(telemetryPath, JSON.stringify(telemetrySamples, null, 2), false); } catch (e) {}
  }

  function appendMetricsJsonl(record) {
    if (selfTest) return;
    try {
      ensureDir(logsDir);
      var line = JSON.stringify(record) + "\n";
      var data = $.NSString.stringWithString($(line)).dataUsingEncoding($.NSUTF8StringEncoding);
      if (!fileManager.fileExistsAtPath($(metricsJsonlPath))) {
        fileManager.createFileAtPathContentsAttributes($(metricsJsonlPath), data, $({}));
      } else {
        var fh = $.NSFileHandle.fileHandleForWritingAtPath($(metricsJsonlPath));
        if (fh && !fh.isNil()) {
          fh.seekToEndOfFile;
          fh.writeData(data);
          fh.closeFile;
        }
      }
    } catch (e) {}
  }

  function recordTelemetry(op, durationMs, meta) {
    if (selfTest) return;
    var dur = Math.max(0, Math.round(Number(durationMs || 0)));
    var ts = new Date().toISOString();
    telemetrySamples.unshift({
      ts: ts,
      op: String(op),
      durationMs: dur,
      meta: meta || {}
    });
    if (telemetrySamples.length > 300) {
      telemetrySamples = telemetrySamples.slice(0, 300);
    }
    saveTelemetry();
    appendMetricsJsonl({
      ts: ts,
      type: "perf",
      version: (typeof appVersionInfo !== "undefined" && appVersionInfo.version) ? appVersionInfo.version : "",
      op: String(op),
      durationMs: dur,
      meta: meta || {}
    });
    logEvent("INFO", "perf", { op: op, durationMs: dur, meta: meta || {} });
  }

  function summarizeTelemetry() {
    var groups = {};
    for (var i = 0; i < telemetrySamples.length; i++) {
      var s = telemetrySamples[i];
      if (!groups[s.op]) {
        groups[s.op] = { op: s.op, count: 0, totalMs: 0, maxMs: 0, lastMs: s.durationMs, lastMeta: s.meta || {} };
      }
      var g = groups[s.op];
      g.count += 1;
      g.totalMs += Number(s.durationMs || 0);
      if (s.durationMs > g.maxMs) g.maxMs = s.durationMs;
    }
    var order = ["app_startup", "icloud_sync", "companion_open", "speech_launch", "ollama_models", "llm_local", "llm_gemini"];
    var out = [];
    for (var j = 0; j < order.length; j++) {
      var key = order[j];
      if (groups[key]) {
        out.push({
          op: key,
          count: groups[key].count,
          lastMs: groups[key].lastMs,
          avgMs: Math.round(groups[key].totalMs / groups[key].count),
          maxMs: groups[key].maxMs,
          lastMeta: groups[key].lastMeta
        });
      }
    }
    return out;
  }

  function localDateKey(d) {
    var dt = d || new Date();
    var y = dt.getFullYear();
    var m = String(dt.getMonth() + 1).padStart(2, "0");
    var day = String(dt.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function localTimeHHMM(d) {
    var dt = d || new Date();
    var hh = String(dt.getHours()).padStart(2, "0");
    var mm = String(dt.getMinutes()).padStart(2, "0");
    return hh + ":" + mm;
  }

  function emptyTracker() {
    return { readDates: [], readTodayIds: {}, bestStreak: 0 };
  }

  function loadTracker() {
    if (selfTest) return emptyTracker();
    var raw = readTextFile(trackerPath);
    if (!raw) return emptyTracker();
    try {
      var t = JSON.parse(raw);
      return {
        readDates: Array.isArray(t.readDates) ? t.readDates : [],
        readTodayIds: (t.readTodayIds && typeof t.readTodayIds === "object") ? t.readTodayIds : {},
        bestStreak: typeof t.bestStreak === "number" ? t.bestStreak : 0
      };
    } catch (e) {
      return emptyTracker();
    }
  }

  function loadFeedback() {
    if (selfTest) return {};
    var raw = readTextFile(feedbackPath);
    if (!raw) return {};
    try {
      var f = JSON.parse(raw);
      return (f && typeof f === "object" && !Array.isArray(f)) ? f : {};
    } catch (e) {
      return {};
    }
  }

  var PRICING_TABLE = [
    { key: "flash-lite", model: "gemini-flash-lite-latest", inPerM: 0.30, outPerM: 2.50, note: "Lowest cost · Local savings benchmark" },
    { key: "flash", model: "gemini-flash-latest", inPerM: 0.75, outPerM: 3.75, note: "Intro rate through Dec 31, 2026 ($1.50/$7.50 std)" },
    { key: "pro", model: "gemini-pro-latest", inPerM: 2.00, outPerM: 12.00, note: "Prompts ≤ 200K tokens" }
  ];

  function getModelRates(modelName) {
    var m = String(modelName || "").toLowerCase();
    if (m.indexOf("flash-lite") !== -1) return { inPerM: 0.30, outPerM: 2.50 };
    if (m.indexOf("pro") !== -1) return { inPerM: 2.00, outPerM: 12.00 };
    if (m.indexOf("flash") !== -1) return { inPerM: 0.75, outPerM: 3.75 };
    return { inPerM: 0.30, outPerM: 2.50 };
  }

  function computeCostUsd(inputTokens, outputTokens, modelName) {
    var rates = getModelRates(modelName);
    return (Number(inputTokens || 0) * rates.inPerM + Number(outputTokens || 0) * rates.outPerM) / 1000000;
  }

  function emptyUsage() {
    return {
      totals: {
        localRequests: 0,
        localInputTokens: 0,
        localOutputTokens: 0,
        costSavedUsd: 0,
        geminiRequests: 0,
        geminiInputTokens: 0,
        geminiOutputTokens: 0,
        costSpentUsd: 0
      },
      events: []
    };
  }

  var USAGE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
  var USAGE_MAX_EVENTS = 5000;

  function pruneOldUsageEvents(events) {
    if (!Array.isArray(events)) return [];
    var cutoff = Date.now() - USAGE_RETENTION_MS;
    var kept = [];
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var ts = ev && ev.ts ? new Date(ev.ts).getTime() : 0;
      if (!isNaN(ts) && ts >= cutoff) {
        kept.push(ev);
      }
      if (kept.length >= USAGE_MAX_EVENTS) break;
    }
    return kept;
  }

  function loadUsage() {
    if (selfTest) return emptyUsage();
    var raw = readTextFile(usagePath);
    if (!raw) return emptyUsage();
    try {
      var u = JSON.parse(raw);
      var base = emptyUsage();
      if (u && u.totals) {
        for (var k in base.totals) {
          if (typeof u.totals[k] === "number" && isFinite(u.totals[k])) {
            base.totals[k] = u.totals[k];
          }
        }
      }
      if (u && Array.isArray(u.events)) {
        base.events = pruneOldUsageEvents(u.events);
      }
      return base;
    } catch (e) {
      return emptyUsage();
    }
  }

  function logEvent(level, event, details) {
    if (selfTest) return;
    try {
      ensureDir(logsDir);
      var detailStr = "";
      if (details !== undefined && details !== null) {
        if (typeof details === "string") {
          detailStr = details;
        } else {
          detailStr = JSON.stringify(details);
        }
        detailStr = detailStr.replace(/"geminiApiKey"\s*:\s*"[^"]*"/g, '"geminiApiKey":"[REDACTED]"');
      }
      var line =
        "[" + new Date().toISOString() + "] [" + level + "] " + event +
        (detailStr ? " | " + detailStr : "") + "\n";
      var data = $.NSString.stringWithString($(line)).dataUsingEncoding($.NSUTF8StringEncoding);
      if (!fileManager.fileExistsAtPath($(logFilePath))) {
        fileManager.createFileAtPathContentsAttributes($(logFilePath), data, $({}));
      } else {
        var fh = $.NSFileHandle.fileHandleForWritingAtPath($(logFilePath));
        if (fh && !fh.isNil()) {
          fh.seekToEndOfFile;
          fh.writeData(data);
          fh.closeFile;
        }
      }
    } catch (e) {}
  }

  function safeCall(label, fn) {
    try {
      return fn();
    } catch (e) {
      logEvent("ERROR", label, {
        message: String((e && e.message) || e),
        stack: String((e && e.stack) || "")
      });
    }
  }

  function ensureDir(path) {
    fileManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(
      $(path),
      true,
      $({}),
      $()
    );
  }

  function readTextFile(path) {
    var str = $.NSString.stringWithContentsOfFileEncodingError(
      $(path),
      $.NSUTF8StringEncoding,
      $()
    );
    if (!str || str.isNil()) {
      return null;
    }
    return ObjC.unwrap(str);
  }

  function writeTextFile(path, text, chmod600) {
    ensureDir(appSupportDir);
    var nsText = $.NSString.stringWithString($(text));
    var ok = Boolean(
      nsText.writeToFileAtomicallyEncodingError(
        $(path),
        true,
        $.NSUTF8StringEncoding,
        $()
      )
    );
    if (ok && chmod600) {
      try {
        fileManager.setAttributesOfItemAtPathError(
          $({ NSFilePosixPermissions: 0o600 }),
          $(path),
          $()
        );
      } catch (e) {
        // Non-fatal
      }
    }
    return ok;
  }

  function readJsonArray(path) {
    var raw = readTextFile(path);
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function getVisibleScreenFrame() {
    var screen = $.NSScreen.mainScreen;
    if (!screen || screen.isNil()) {
      var screens = $.NSScreen.screens;
      if (screens && !screens.isNil() && screens.count > 0) {
        screen = screens.objectAtIndex(0);
      }
    }
    if (screen && !screen.isNil()) {
      return screen.visibleFrame;
    }
    return $.NSMakeRect(0, 0, 1440, 900);
  }

  var DEFAULT_GUIDELINES = [
    "- Always use natural, warm, everyday Standard French (avoid regional slang or dialect).",
    "- Keep each spoken turn short (1–2 sentences) so a busy parent can read and say it out loud right away.",
    "- Always include simple English-friendly hyphenated phonetics (NEVER use IPA symbols).",
    "- When the user replies in French, gently affirm and offer a light polish in the coaching field if helpful.",
    "- When the user replies in English, show how to say it naturally in Standard French inside coaching and continue the scene.",
    "- Always suggest 2–3 natural short replies with phonetics so the conversation keeps flowing."
  ].join("\n");

  function defaultPrefs() {
    var vf = getVisibleScreenFrame();
    return {
      x: Math.round(vf.origin.x + vf.size.width - CARD_WIDTH - DEFAULT_INSET),
      topY: Math.round(vf.origin.y + vf.size.height - DEFAULT_INSET),
      floating: false,
      refreshMode: "interval",
      intervalMinutes: 30,
      refreshTimes: ["08:00", "12:30", "17:30"],
      activeHoursEnabled: false,
      activeStart: "07:00",
      activeEnd: "21:00",
      notifyOnRefresh: true,
      notifySound: false,
      voice: "Amélie",
      llmProvider: "auto",
      autoFallbackMigrated: true,
      ollamaUrl: "http://127.0.0.1:11434",
      ollamaModel: "gemma4:26b-nvfp4",
      geminiApiKey: "",
      geminiModel: "gemini-flash-lite-latest",
      guidelines: DEFAULT_GUIDELINES
    };
  }

  function loadPrefs() {
    var defaults = defaultPrefs();
    var raw = readTextFile(prefsPath);
    if (!raw) return defaults;
    try {
      var p = JSON.parse(raw);
      var gm = (typeof p.geminiModel === "string" && p.geminiModel.trim())
        ? p.geminiModel.trim()
        : defaults.geminiModel;
      // Migrate pinned older models to the rolling Flash-Lite alias
      if (gm === "gemini-2.5-flash" || gm === "gemini-2.5-flash-lite" || gm === "gemini-3.5-flash-lite") {
        gm = "gemini-flash-lite-latest";
      }
      var providerVal = (p.llmProvider === "auto" || p.llmProvider === "gemini" || p.llmProvider === "ollama")
        ? p.llmProvider
        : defaults.llmProvider;
      var migrated = Boolean(p.autoFallbackMigrated);
      if (providerVal === "ollama" && !migrated) {
        providerVal = "auto";
        migrated = true;
      }
      return {
        x: typeof p.x === "number" && isFinite(p.x) ? p.x : defaults.x,
        topY: typeof p.topY === "number" && isFinite(p.topY) ? p.topY : defaults.topY,
        floating: typeof p.floating === "boolean" ? p.floating : defaults.floating,
        refreshMode: (p.refreshMode === "interval" || p.refreshMode === "daily" || p.refreshMode === "times" || p.refreshMode === "manual")
          ? p.refreshMode
          : (p.intervalMinutes === 0 ? "manual" : defaults.refreshMode),
        intervalMinutes:
          typeof p.intervalMinutes === "number" && p.intervalMinutes >= 0 && isFinite(p.intervalMinutes)
            ? p.intervalMinutes
            : defaults.intervalMinutes,
        refreshTimes: Array.isArray(p.refreshTimes) && p.refreshTimes.length > 0
          ? p.refreshTimes.filter(function (t) { return typeof t === "string" && /^\d{2}:\d{2}$/.test(t.trim()); })
          : defaults.refreshTimes,
        activeHoursEnabled: typeof p.activeHoursEnabled === "boolean" ? p.activeHoursEnabled : defaults.activeHoursEnabled,
        activeStart: (typeof p.activeStart === "string" && /^\d{2}:\d{2}$/.test(p.activeStart)) ? p.activeStart : defaults.activeStart,
        activeEnd: (typeof p.activeEnd === "string" && /^\d{2}:\d{2}$/.test(p.activeEnd)) ? p.activeEnd : defaults.activeEnd,
        notifyOnRefresh: typeof p.notifyOnRefresh === "boolean" ? p.notifyOnRefresh : defaults.notifyOnRefresh,
        notifySound: typeof p.notifySound === "boolean" ? p.notifySound : defaults.notifySound,
        voice: typeof p.voice === "string" && p.voice.trim() ? p.voice.trim() : defaults.voice,
        llmProvider: providerVal,
        autoFallbackMigrated: migrated,
        ollamaUrl: typeof p.ollamaUrl === "string" && p.ollamaUrl.trim() ? p.ollamaUrl.trim().replace(/\/+$/, "") : defaults.ollamaUrl,
        ollamaModel: typeof p.ollamaModel === "string" && p.ollamaModel.trim() ? p.ollamaModel.trim() : defaults.ollamaModel,
        geminiApiKey: typeof p.geminiApiKey === "string" ? p.geminiApiKey.trim() : "",
        geminiModel: gm,
        guidelines: (typeof p.guidelines === "string" && p.guidelines.trim() && p.guidelines.indexOf("Québec/Montreal French") === -1)
          ? p.guidelines
          : defaults.guidelines
      };
    } catch (e) {
      return defaults;
    }
  }

  var prefs = loadPrefs();

  function setupICloudSync() {
    if (selfTest || !syncActive) return;
    var syncT0 = Date.now();
    try {
      ensureDir(dataDir);
      var syncFiles = ["history.json", "custom_phrases.json", "favorites.json", "usage.json", "tracker.json", "feedback.json"];
      for (var i = 0; i < syncFiles.length; i++) {
        var name = syncFiles[i];
        var oldCloudP = oldICloudDir + "/" + name;
        var localP = appSupportDir + "/" + name;
        var cloudP = dataDir + "/" + name;
        if (!fileManager.fileExistsAtPath($(cloudP))) {
          if (fileManager.fileExistsAtPath($(oldCloudP))) {
            fileManager.copyItemAtPathToPathError($(oldCloudP), $(cloudP), $());
          } else if (fileManager.fileExistsAtPath($(localP))) {
            fileManager.copyItemAtPathToPathError($(localP), $(cloudP), $());
          }
        }
      }
      // Keep bundled phrases.json and iPad Scriptable widget updated in iCloud Drive
      var cloudPhrases = dataDir + "/phrases.json";
      if (fileManager.fileExistsAtPath($(phrasesPath))) {
        var srcPhrases = readTextFile(phrasesPath);
        if (srcPhrases) {
          writeTextFile(cloudPhrases, srcPhrases, false);
        }
      }
      var bundledIpad = resourcesDir + "/Allo-iPad.js";
      var cloudIpad = dataDir + "/Allo-iPad.js";
      if (fileManager.fileExistsAtPath($(bundledIpad))) {
        var srcIpad = readTextFile(bundledIpad);
        if (srcIpad) {
          writeTextFile(cloudIpad, srcIpad, false);
        }
      }
    } catch (e) {
      logEvent("WARN", "icloud_sync_setup_failed", String(e.message || e));
    }
    recordTelemetry("icloud_sync", Date.now() - syncT0, { active: syncActive });
  }
  setupICloudSync();

  var history = selfTest ? [] : readJsonArray(historyPath);
  var customPhrases = selfTest ? [] : readJsonArray(customPhrasesPath);
  var favorites = selfTest ? [] : readJsonArray(favoritesPath);
  var usage = loadUsage();
  var tracker = loadTracker();
  var feedback = loadFeedback();

  function saveTracker() {
    if (selfTest) return;
    try { writeTextFile(trackerPath, JSON.stringify(tracker, null, 2), false); } catch (e) {}
  }

  function saveFeedback() {
    if (selfTest) return;
    try { writeTextFile(feedbackPath, JSON.stringify(feedback, null, 2), false); } catch (e) {}
  }

  function computeStreakStats() {
    var set = {};
    for (var i = 0; i < tracker.readDates.length; i++) {
      set[tracker.readDates[i]] = true;
    }
    var today = localDateKey(new Date());
    var readToday = Boolean(set[today]);
    var currentStreak = 0;
    var cursor = new Date();
    if (!readToday) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (set[localDateKey(cursor)]) {
      currentStreak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    if (currentStreak > (tracker.bestStreak || 0)) {
      tracker.bestStreak = currentStreak;
    }
    var last14 = [];
    for (var d = 13; d >= 0; d--) {
      var dt = new Date();
      dt.setDate(dt.getDate() - d);
      var k = localDateKey(dt);
      last14.push({ date: k, read: Boolean(set[k]) });
    }
    return {
      readToday: readToday,
      currentStreak: currentStreak,
      bestStreak: tracker.bestStreak || currentStreak,
      totalDays: Object.keys(set).length,
      todayKey: today,
      readIdsToday: tracker.readTodayIds[today] || [],
      last14Days: last14
    };
  }

  function markPhraseRead(phrase) {
    var p = phrase || currentPhrase;
    if (!p) return;
    var today = localDateKey(new Date());
    if (tracker.readDates.indexOf(today) === -1) {
      tracker.readDates.push(today);
      tracker.readDates.sort();
    }
    if (!Array.isArray(tracker.readTodayIds[today])) {
      tracker.readTodayIds[today] = [];
    }
    if (tracker.readTodayIds[today].indexOf(p.id) === -1) {
      tracker.readTodayIds[today].push(p.id);
    }
    computeStreakStats(); // updates bestStreak
    saveTracker();
    syncFooterButtons();
    pushStateToWebView();
    logEvent("INFO", "phrase_read", { id: p.id, date: today, streak: computeStreakStats().currentStreak });
  }

  function setFeedbackVote(entry) {
    if (!entry || !entry.id) return;
    var id = String(entry.id);
    var vote = entry.vote === "down" ? "down" : "up";
    if (feedback[id] && feedback[id].vote === vote) {
      delete feedback[id];
    } else {
      feedback[id] = {
        id: id,
        vote: vote,
        source: String(entry.source || "curated"),
        model: String(entry.model || ""),
        category: String(entry.category || "General"),
        french: String(entry.french || ""),
        ts: new Date().toISOString()
      };
    }
    saveFeedback();
    syncFooterButtons();
    pushStateToWebView();
  }

  function saveUsage() {
    if (selfTest) return;
    try {
      writeTextFile(usagePath, JSON.stringify(usage, null, 2), false);
    } catch (e) {}
  }

  function recordUsageEvent(provider, model, inputTokens, outputTokens, mode, fellBack) {
    var inTok = Math.max(0, Math.round(Number(inputTokens || 0)));
    var outTok = Math.max(0, Math.round(Number(outputTokens || 0)));
    var isLocal = provider === "ollama";
    // Local savings benchmarked conservatively against gemini-flash-lite-latest
    var costUsd = computeCostUsd(inTok, outTok, isLocal ? "gemini-flash-lite-latest" : model);
    if (isLocal) {
      usage.totals.localRequests += 1;
      usage.totals.localInputTokens += inTok;
      usage.totals.localOutputTokens += outTok;
      usage.totals.costSavedUsd += costUsd;
    } else {
      usage.totals.geminiRequests += 1;
      usage.totals.geminiInputTokens += inTok;
      usage.totals.geminiOutputTokens += outTok;
      usage.totals.costSpentUsd += costUsd;
    }
    var ev = {
      ts: new Date().toISOString(),
      provider: provider,
      model: model,
      inputTokens: inTok,
      outputTokens: outTok,
      costUsd: costUsd,
      kind: isLocal ? "saved" : "spent",
      mode: mode,
      fellBack: Boolean(fellBack)
    };
    usage.events.unshift(ev);
    usage.events = pruneOldUsageEvents(usage.events);
    saveUsage();
    appendMetricsJsonl({
      ts: ev.ts,
      type: "usage",
      version: (typeof appVersionInfo !== "undefined" && appVersionInfo.version) ? appVersionInfo.version : "",
      provider: ev.provider,
      model: ev.model,
      inputTokens: ev.inputTokens,
      outputTokens: ev.outputTokens,
      costUsd: ev.costUsd,
      kind: ev.kind,
      mode: ev.mode,
      fellBack: ev.fellBack
    });
  }

  function savePrefs() {
    if (selfTest) return;
    try {
      writeTextFile(prefsPath, JSON.stringify(prefs, null, 2), true);
    } catch (e) {}
  }

  function saveHistory() {
    if (selfTest) return;
    try {
      writeTextFile(historyPath, JSON.stringify(history, null, 2), false);
    } catch (e) {}
  }

  function saveCustomPhrases() {
    if (selfTest) return;
    try {
      writeTextFile(customPhrasesPath, JSON.stringify(customPhrases, null, 2), false);
    } catch (e) {}
  }

  function saveFavorites() {
    if (selfTest) return;
    try {
      writeTextFile(favoritesPath, JSON.stringify(favorites, null, 2), false);
    } catch (e) {}
  }

  // ---- Phrase loading & shuffle-bag randomization ----
  function validatePhrasesArray(arr) {
    if (!Array.isArray(arr) || arr.length === 0) {
      throw new Error("phrases.json must be a non-empty JSON array");
    }
    var valid = [];
    for (var idx = 0; idx < arr.length; idx++) {
      var item = arr[idx];
      if (
        !item ||
        typeof item.id !== "string" || !item.id.trim() ||
        typeof item.french !== "string" || !item.french.trim() ||
        typeof item.phonetic !== "string" || !item.phonetic.trim() ||
        typeof item.english !== "string" || !item.english.trim() ||
        typeof item.category !== "string" || !item.category.trim() ||
        typeof item.note !== "string" || !item.note.trim()
      ) {
        throw new Error("Invalid phrase entry at index " + idx);
      }
      valid.push({
        id: item.id.trim(),
        french: item.french.trim(),
        phonetic: item.phonetic.trim(),
        english: item.english.trim(),
        category: item.category.trim(),
        note: item.note.trim()
      });
    }
    return valid;
  }

  function loadPhrasesFromDisk() {
    var raw = readTextFile(phrasesPath);
    if (!raw) {
      throw new Error("Unable to read phrases file: " + phrasesPath);
    }
    return validatePhrasesArray(JSON.parse(raw));
  }

  var builtInPhrases = loadPhrasesFromDisk();
  var appVersionInfo = { version: "2.1.0", buildDate: "" };
  try {
    var rawVer = readTextFile(versionJsonPath);
    if (rawVer) {
      var parsedVer = JSON.parse(rawVer);
      if (parsedVer && typeof parsedVer.version === "string") {
        appVersionInfo.version = parsedVer.version;
      }
      if (parsedVer && typeof parsedVer.buildDate === "string") {
        appVersionInfo.buildDate = parsedVer.buildDate;
      }
    }
  } catch (e) {}
  var shuffleQueue = [];
  var lastPhraseId = null;
  var currentPhrase = builtInPhrases[0];

  function allPhrases() {
    return customPhrases.concat(builtInPhrases);
  }

  function findPhraseById(id) {
    var deck = allPhrases();
    for (var i = 0; i < deck.length; i++) {
      if (deck[i].id === id) return deck[i];
    }
    return null;
  }

  function refillShuffleQueue() {
    var deck = allPhrases();
    var filtered = deck.filter(function (p) {
      var fb = feedback[p.id];
      return !(fb && fb.vote === "down");
    });
    if (filtered.length === 0) filtered = deck;
    var ids = [];
    for (var i = 0; i < filtered.length; i++) {
      ids.push(filtered[i].id);
    }
    for (var k = ids.length - 1; k > 0; k--) {
      var r = Math.floor(Math.random() * (k + 1));
      var tmp = ids[k];
      ids[k] = ids[r];
      ids[r] = tmp;
    }
    if (ids.length > 1 && ids[0] === lastPhraseId) {
      var swap = ids[0];
      ids[0] = ids[ids.length - 1];
      ids[ids.length - 1] = swap;
    }
    shuffleQueue = ids;
  }

  function pickNextPhrase() {
    var nextPhrase = null;
    while (!nextPhrase) {
      if (shuffleQueue.length === 0) {
        refillShuffleQueue();
      }
      var nextId = shuffleQueue.shift();
      nextPhrase = findPhraseById(nextId);
      if (shuffleQueue.length === 0 && !nextPhrase) {
        nextPhrase = allPhrases()[0];
        break;
      }
    }
    return nextPhrase;
  }

  function recordHistory(phrase) {
    if (selfTest || !phrase) return;
    if (history.length > 0 && history[0].id === phrase.id) {
      return;
    }
    history.unshift({
      id: phrase.id,
      french: phrase.french,
      phonetic: phrase.phonetic,
      english: phrase.english,
      category: phrase.category,
      note: phrase.note || "",
      shownAt: new Date().toISOString()
    });
    if (history.length > MAX_HISTORY) {
      history = history.slice(0, MAX_HISTORY);
    }
    saveHistory();
  }

  // ---- Build Desktop NSPanel ----
  var styleMask =
    $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel;
  var initialFrame = $.NSMakeRect(prefs.x, prefs.topY - MIN_CARD_HEIGHT, CARD_WIDTH, MIN_CARD_HEIGHT);
  var panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    initialFrame,
    styleMask,
    $.NSBackingStoreBuffered,
    false
  );
  panel.hidesOnDeactivate = false;
  panel.opaque = false;
  panel.backgroundColor = $.NSColor.clearColor;
  panel.hasShadow = true;
  panel.movableByWindowBackground = true;
  panel.collectionBehavior =
    $.NSWindowCollectionBehaviorCanJoinAllSpaces |
    $.NSWindowCollectionBehaviorStationary |
    $.NSWindowCollectionBehaviorIgnoresCycle;

  function applyWindowLevel() {
    if (prefs.floating) {
      panel.level = $.NSFloatingWindowLevel;
    } else {
      panel.level = $.CGWindowLevelForKey($.kCGDesktopIconWindowLevelKey) + 1;
    }
  }
  applyWindowLevel();

  // ---- Visual effect frosted-glass card ----
  var effectView = $.NSVisualEffectView.alloc.initWithFrame(
    $.NSMakeRect(0, 0, CARD_WIDTH, MIN_CARD_HEIGHT)
  );
  effectView.material = $.NSVisualEffectMaterialPopover;
  effectView.blendingMode = $.NSVisualEffectBlendingModeBehindWindow;
  effectView.state = $.NSVisualEffectStateActive;
  effectView.wantsLayer = true;
  effectView.layer.cornerRadius = 22;
  effectView.layer.masksToBounds = true;
  effectView.layer.borderWidth = 0.75;
  effectView.layer.setBorderColor($.CGColorCreateGenericGray(0.5, 0.28));
  effectView.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
  panel.contentView = effectView;

  // ---- Typography & colors ----
  var headerFont = $.NSFont.systemFontOfSizeWeight(11, $.NSFontWeightSemibold);
  var frenchFont = $.NSFont.systemFontOfSizeWeight(21, $.NSFontWeightSemibold);
  var basePhoneticFont = $.NSFont.systemFontOfSizeWeight(13.5, $.NSFontWeightMedium);
  var phoneticFont = $.NSFontManager.sharedFontManager.convertFontToHaveTrait(
    basePhoneticFont,
    $.NSItalicFontMask
  );
  var englishFont = $.NSFont.systemFontOfSizeWeight(14.5, $.NSFontWeightRegular);
  var symbolConfig = $.NSImageSymbolConfiguration.configurationWithPointSizeWeight(
    12.5,
    $.NSFontWeightMedium
  );

  function makeIconButton(symbolName, tooltip) {
    var btn = $.NSButton.alloc.initWithFrame($.NSMakeRect(0, 0, 26, 26));
    btn.bordered = false;
    btn.bezelStyle = $.NSBezelStyleRegularSquare;
    btn.title = $("");
    var img = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(
      $(symbolName),
      $(tooltip)
    );
    if (img && !img.isNil()) {
      btn.image = img.imageWithSymbolConfiguration(symbolConfig);
    }
    btn.imagePosition = $.NSImageOnly;
    btn.contentTintColor = $.NSColor.secondaryLabelColor;
    btn.toolTip = $(tooltip);
    effectView.addSubview(btn);
    return btn;
  }

  // ---- Subviews ----
  var headerLabel = $.NSTextField.labelWithString($("FRENCH"));
  headerLabel.font = headerFont;
  headerLabel.textColor = $.NSColor.secondaryLabelColor;
  headerLabel.lineBreakMode = $.NSLineBreakByTruncatingTail;
  effectView.addSubview(headerLabel);

  var openAppBtn = makeIconButton("clock.arrow.circlepath", "Open History & Full App");
  var speakBtn = makeIconButton("speaker.wave.2", "Listen in French");
  var nextBtn = makeIconButton("arrow.clockwise", "Next phrase");

  var frenchLabel = $.NSTextField.wrappingLabelWithString($(""));
  frenchLabel.font = frenchFont;
  frenchLabel.textColor = $.NSColor.labelColor;
  frenchLabel.preferredMaxLayoutWidth = CONTENT_WIDTH;
  effectView.addSubview(frenchLabel);

  var phoneticLabel = $.NSTextField.wrappingLabelWithString($(""));
  phoneticLabel.font = phoneticFont;
  phoneticLabel.textColor = $.NSColor.systemBlueColor;
  phoneticLabel.preferredMaxLayoutWidth = CONTENT_WIDTH;
  effectView.addSubview(phoneticLabel);

  var dividerView = $.NSBox.alloc.initWithFrame($.NSMakeRect(PAD_X, 0, CONTENT_WIDTH, DIVIDER_HEIGHT));
  dividerView.boxType = $.NSBoxSeparator;
  dividerView.alphaValue = 0.6;
  effectView.addSubview(dividerView);

  var englishLabel = $.NSTextField.wrappingLabelWithString($(""));
  englishLabel.font = englishFont;
  englishLabel.textColor = $.NSColor.labelColor.colorWithAlphaComponent(0.88);
  englishLabel.preferredMaxLayoutWidth = CONTENT_WIDTH;
  effectView.addSubview(englishLabel);

  // Footer row: Mark Read / Streak + Thumbs Up / Down
  var readBtn = $.NSButton.alloc.initWithFrame($.NSMakeRect(PAD_X, 12, 160, FOOTER_HEIGHT));
  readBtn.bordered = false;
  readBtn.bezelStyle = $.NSBezelStyleRegularSquare;
  readBtn.alignment = $.NSTextAlignmentLeft;
  readBtn.imagePosition = $.NSImageLeft;
  readBtn.font = $.NSFont.systemFontOfSizeWeight(11.5, $.NSFontWeightMedium);
  readBtn.title = $("Mark Read");
  readBtn.toolTip = $("Mark today's phrase as read to keep your streak");
  effectView.addSubview(readBtn);

  var copyBtn = makeIconButton("doc.on.doc", "Copy phrase to clipboard");
  var thumbUpBtn = makeIconButton("hand.thumbsup", "Helpful phrase");
  var thumbDownBtn = makeIconButton("hand.thumbsdown", "Less helpful phrase");

  function syncFooterButtons() {
    var stats = computeStreakStats();
    var readSym = stats.readToday ? "checkmark.circle.fill" : "checkmark.circle";
    var rImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription($(readSym), $("Read"));
    if (rImg && !rImg.isNil()) {
      readBtn.image = rImg.imageWithSymbolConfiguration(symbolConfig);
    }
    readBtn.title = $(stats.readToday ? (" Read · 🔥 " + stats.currentStreak + "d") : " Mark Read");
    readBtn.contentTintColor = stats.readToday ? $.NSColor.systemGreenColor : $.NSColor.secondaryLabelColor;

    var fb = currentPhrase ? feedback[currentPhrase.id] : null;
    var upSym = (fb && fb.vote === "up") ? "hand.thumbsup.fill" : "hand.thumbsup";
    var dnSym = (fb && fb.vote === "down") ? "hand.thumbsdown.fill" : "hand.thumbsdown";
    var uImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription($(upSym), $("Helpful"));
    var dImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription($(dnSym), $("Not helpful"));
    if (uImg && !uImg.isNil()) thumbUpBtn.image = uImg.imageWithSymbolConfiguration(symbolConfig);
    if (dImg && !dImg.isNil()) thumbDownBtn.image = dImg.imageWithSymbolConfiguration(symbolConfig);
    thumbUpBtn.contentTintColor = (fb && fb.vote === "up") ? $.NSColor.systemBlueColor : $.NSColor.secondaryLabelColor;
    thumbDownBtn.contentTintColor = (fb && fb.vote === "down") ? $.NSColor.systemRedColor : $.NSColor.secondaryLabelColor;
  }

  // ---- Layout & measurement ----
  var isProgrammaticMove = false;

  function measureLabelHeight(label, maxWidth) {
    label.preferredMaxLayoutWidth = maxWidth;
    var fitted = label.cell.cellSizeForBounds($.NSMakeRect(0, 0, maxWidth, 10000));
    var h = Math.ceil(fitted.height);
    if (h <= 0 || !isFinite(h)) {
      var fs = label.fittingSize;
      h = Math.ceil(fs.height);
    }
    return Math.max(16, h);
  }

  function clampFrameToScreen(x, topY, width, height) {
    var vf = getVisibleScreenFrame();
    var minX = vf.origin.x + 8;
    var maxX = vf.origin.x + vf.size.width - width - 8;
    var clampedX = Math.max(minX, Math.min(x, maxX));

    var maxTopY = vf.origin.y + vf.size.height - 8;
    var minTopY = vf.origin.y + height + 8;
    var clampedTopY = Math.max(minTopY, Math.min(topY, maxTopY));

    return {
      x: Math.round(clampedX),
      topY: Math.round(clampedTopY),
      originY: Math.round(clampedTopY - height)
    };
  }

  function renderPhrase(phrase, animateResize, shouldRecordHistory) {
    currentPhrase = phrase;
    lastPhraseId = phrase.id;

    headerLabel.stringValue = $("🇫🇷  " + phrase.category.toUpperCase());
    frenchLabel.stringValue = $(phrase.french);
    phoneticLabel.stringValue = $(phrase.phonetic);
    englishLabel.stringValue = $(phrase.english);

    var frenchH = measureLabelHeight(frenchLabel, CONTENT_WIDTH);
    var phoneticH = measureLabelHeight(phoneticLabel, CONTENT_WIDTH);
    var englishH = measureLabelHeight(englishLabel, CONTENT_WIDTH);

    var contentHeight =
      PAD_TOP +
      HEADER_HEIGHT +
      GAP_HEADER_TO_FRENCH +
      frenchH +
      GAP_FRENCH_TO_PHONETIC +
      phoneticH +
      GAP_PHONETIC_TO_DIVIDER +
      DIVIDER_HEIGHT +
      GAP_DIVIDER_TO_ENGLISH +
      englishH +
      GAP_ENGLISH_TO_FOOTER +
      FOOTER_HEIGHT +
      PAD_BOTTOM;

    var cardH = Math.max(MIN_CARD_HEIGHT, contentHeight);
    var extraY = Math.max(0, Math.floor((cardH - contentHeight) / 2));

    var cursorTop = cardH - PAD_TOP - extraY;

    // Header row (label + 3 compact icon buttons)
    var headerBottom = cursorTop - HEADER_HEIGHT;
    var btnSize = 24;
    var btnGap = 2;
    var btnY = headerBottom + Math.round((HEADER_HEIGHT - btnSize) / 2);
    var rightEdge = CARD_WIDTH - PAD_X + 4;
    nextBtn.frame = $.NSMakeRect(rightEdge - btnSize, btnY, btnSize, btnSize);
    speakBtn.frame = $.NSMakeRect(rightEdge - btnSize * 2 - btnGap, btnY, btnSize, btnSize);
    openAppBtn.frame = $.NSMakeRect(rightEdge - btnSize * 3 - btnGap * 2, btnY, btnSize, btnSize);
    var headerTextWidth = CONTENT_WIDTH - (btnSize * 3 + btnGap * 2) - 8;
    headerLabel.frame = $.NSMakeRect(PAD_X, headerBottom + 4, headerTextWidth, 16);
    cursorTop = headerBottom - GAP_HEADER_TO_FRENCH;

    // French phrase
    var frenchBottom = cursorTop - frenchH;
    frenchLabel.frame = $.NSMakeRect(PAD_X, frenchBottom, CONTENT_WIDTH, frenchH);
    cursorTop = frenchBottom - GAP_FRENCH_TO_PHONETIC;

    // Phonetic pronunciation
    var phoneticBottom = cursorTop - phoneticH;
    phoneticLabel.frame = $.NSMakeRect(PAD_X, phoneticBottom, CONTENT_WIDTH, phoneticH);
    cursorTop = phoneticBottom - GAP_PHONETIC_TO_DIVIDER;

    // Divider
    var dividerBottom = cursorTop - DIVIDER_HEIGHT;
    dividerView.frame = $.NSMakeRect(PAD_X, dividerBottom, CONTENT_WIDTH, DIVIDER_HEIGHT);
    cursorTop = dividerBottom - GAP_DIVIDER_TO_ENGLISH;

    // English translation
    var englishBottom = cursorTop - englishH;
    englishLabel.frame = $.NSMakeRect(PAD_X, englishBottom, CONTENT_WIDTH, englishH);
    cursorTop = englishBottom - GAP_ENGLISH_TO_FOOTER;

    // Footer row (Mark Read + Copy + Thumbs Up/Down)
    var footerBottom = cursorTop - FOOTER_HEIGHT;
    readBtn.frame = $.NSMakeRect(PAD_X - 2, footerBottom, 165, FOOTER_HEIGHT);
    thumbDownBtn.frame = $.NSMakeRect(rightEdge - btnSize, footerBottom, btnSize, FOOTER_HEIGHT);
    thumbUpBtn.frame = $.NSMakeRect(rightEdge - btnSize * 2 - btnGap, footerBottom, btnSize, FOOTER_HEIGHT);
    copyBtn.frame = $.NSMakeRect(rightEdge - btnSize * 3 - btnGap * 2, footerBottom, btnSize, FOOTER_HEIGHT);
    syncFooterButtons();

    // Keep top-left anchor fixed while resizing height
    var currentFrame = panel.frame;
    var anchorX = selfTest ? prefs.x : currentFrame.origin.x;
    var anchorTopY = selfTest ? prefs.topY : currentFrame.origin.y + currentFrame.size.height;
    var clamped = clampFrameToScreen(anchorX, anchorTopY, CARD_WIDTH, cardH);

    isProgrammaticMove = true;
    panel.setFrameDisplayAnimate(
      $.NSMakeRect(clamped.x, clamped.originY, CARD_WIDTH, cardH),
      true,
      Boolean(animateResize)
    );
    effectView.frame = $.NSMakeRect(0, 0, CARD_WIDTH, cardH);
    isProgrammaticMove = false;

    if (shouldRecordHistory) {
      recordHistory(phrase);
    }
    pushStateToWebView();

    return {
      width: CARD_WIDTH,
      height: cardH,
      frenchHeight: frenchH,
      phoneticHeight: phoneticH,
      englishHeight: englishH
    };
  }

  // ---- Retained mutable state ----
  var activeSpeechTask = null;
  var rotationTimer = null;
  var copyResetTimer = null;
  var desktopMenuItems = [];
  var floatingMenuItems = [];
  var intervalMenuItems = [];
  var companionWindow = null;
  var webView = null;
  var webViewReady = false;
  var activeTabOnOpen = "history";
  var activeGeminiTask = null;
  var activeGeminiOutPipe = null;
  var activeGeminiTempBody = null;
  var activeGeminiMode = "chat"; // "chat" | "test" | "ollama_tags"
  var activeLLMProvider = "ollama";
  var activeTurnContext = null;
  var activeRequestStartMs = 0;
  var ollamaModels = [];

  function syncMenuStates() {
    for (var i = 0; i < desktopMenuItems.length; i++) {
      desktopMenuItems[i].state = prefs.floating ? $.NSControlStateValueOff : $.NSControlStateValueOn;
    }
    for (var j = 0; j < floatingMenuItems.length; j++) {
      floatingMenuItems[j].state = prefs.floating ? $.NSControlStateValueOn : $.NSControlStateValueOff;
    }
    for (var k = 0; k < intervalMenuItems.length; k++) {
      var item = intervalMenuItems[k];
      item.state = Number(item.tag) === Number(prefs.intervalMinutes)
        ? $.NSControlStateValueOn
        : $.NSControlStateValueOff;
    }
  }

  function stopSpeech() {
    if (activeSpeechTask && !activeSpeechTask.isNil()) {
      try {
        if (activeSpeechTask.isRunning) {
          activeSpeechTask.terminate;
        }
      } catch (e) {}
      activeSpeechTask = null;
    }
  }

  function speakText(text, slow) {
    stopSpeech();
    var t0 = Date.now();
    try {
      var task = $.NSTask.alloc.init;
      task.launchPath = $("/usr/bin/say");
      var voiceName = prefs.voice || "Amélie";
      var cmdArgs = ["-v", voiceName];
      if (slow) {
        cmdArgs.push("-r", "135");
      }
      cmdArgs.push(String(text || currentPhrase.french));
      task.arguments = $(cmdArgs);
      task.launch;
      activeSpeechTask = task;
      recordTelemetry("speech_launch", Date.now() - t0, { voice: voiceName, slow: Boolean(slow) });
    } catch (e) {
      activeSpeechTask = null;
    }
  }

  function copyToClipboard(text) {
    var pb = $.NSPasteboard.generalPasteboard;
    if (pb && !pb.isNil()) {
      pb.clearContents;
      pb.setStringForType($(String(text)), $.NSPasteboardTypeString);
      return true;
    }
    return false;
  }

  // ---- Companion App Window (NSWindow + WKWebView) ----
  function evalInWebView(js) {
    if (!webView || webView.isNil()) return;
    var sig = webView.methodSignatureForSelector("evaluateJavaScript:completionHandler:");
    var inv = $.NSInvocation.invocationWithMethodSignature(sig);
    inv.target = webView;
    inv.selector = "evaluateJavaScript:completionHandler:";
    var jsRef = Ref("@");
    jsRef[0] = $(js);
    inv.setArgumentAtIndex(jsRef, 2);
    inv.retainArguments;
    inv.invoke;
  }

  function sendEventToWebView(eventObj) {
    if (!webView || webView.isNil() || !webViewReady) return;
    var js = "window.__onAppEvent && window.__onAppEvent(" + JSON.stringify(eventObj) + ");";
    evalInWebView(js);
  }

  function buildStatePayload(tabOverride) {
    return {
      currentPhrase: currentPhrase,
      history: history,
      phrases: builtInPhrases,
      customPhrases: customPhrases,
      favorites: favorites,
      prefs: {
        floating: prefs.floating,
        refreshMode: prefs.refreshMode,
        intervalMinutes: prefs.intervalMinutes,
        refreshTimes: prefs.refreshTimes,
        activeHoursEnabled: prefs.activeHoursEnabled,
        activeStart: prefs.activeStart,
        activeEnd: prefs.activeEnd,
        notifyOnRefresh: prefs.notifyOnRefresh,
        notifySound: prefs.notifySound,
        voice: prefs.voice,
        llmProvider: prefs.llmProvider,
        ollamaUrl: prefs.ollamaUrl,
        ollamaModel: prefs.ollamaModel,
        geminiModel: prefs.geminiModel,
        guidelines: prefs.guidelines
      },
      defaultGuidelines: DEFAULT_GUIDELINES,
      ollamaModels: ollamaModels,
      usage: usage,
      pricingTable: PRICING_TABLE,
      tracker: computeStreakStats(),
      feedback: feedback,
      telemetry: summarizeTelemetry(),
      hasApiKey: Boolean(prefs.geminiApiKey && prefs.geminiApiKey.length > 0),
      activeTab: tabOverride || null,
      appVersion: appVersionInfo.version,
      buildDate: appVersionInfo.buildDate,
      sync: {
        active: syncActive,
        dataDir: dataDir
      }
    };
  }

  function pushStateToWebView(tabOverride) {
    sendEventToWebView({
      type: "state",
      data: buildStatePayload(tabOverride)
    });
  }

  function ensureCompanionWindow() {
    if (companionWindow && !companionWindow.isNil()) {
      return;
    }
    var winRect = $.NSMakeRect(220, 180, 760, 600);
    var mask =
      $.NSWindowStyleMaskTitled |
      $.NSWindowStyleMaskClosable |
      $.NSWindowStyleMaskMiniaturizable |
      $.NSWindowStyleMaskResizable;

    companionWindow = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
      winRect,
      mask,
      $.NSBackingStoreBuffered,
      false
    );
    companionWindow.title = $("Allo");
    companionWindow.minSize = $.NSMakeSize(600, 480);
    companionWindow.releasedWhenClosed = false;
    companionWindow.delegate = controller;
    companionWindow.center;

    var cfg = $.WKWebViewConfiguration.alloc.init;
    cfg.userContentController.addScriptMessageHandlerName(controller, $("app"));

    webView = $.WKWebView.alloc.initWithFrameConfiguration(
      $.NSMakeRect(0, 0, 760, 600),
      cfg
    );
    webView.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
    companionWindow.contentView = webView;

    var html = readTextFile(appHtmlPath);
    if (!html) {
      html = "<html><body style='font-family:-apple-system;padding:24px;'>Could not load app.html</body></html>";
    } else {
      try {
        var iconPath = resourcesDir + "/allo-icon.png";
        var iconData = $.NSData.dataWithContentsOfFile($(iconPath));
        if (iconData && !iconData.isNil()) {
          var b64 = ObjC.unwrap(iconData.base64EncodedStringWithOptions(0));
          html = html.replace('src="allo-icon.png"', 'src="data:image/png;base64,' + b64 + '"');
        }
      } catch (e) {}
    }
    webView.loadHTMLStringBaseURL(
      $(html),
      $.NSURL.fileURLWithPath($(resourcesDir))
    );
  }

  function openCompanionWindow(tabName) {
    var openT0 = Date.now();
    activeTabOnOpen = tabName || "history";
    logEvent("INFO", "companion_open", { tab: activeTabOnOpen });
    ensureCompanionWindow();
    if (webViewReady) {
      pushStateToWebView(activeTabOnOpen);
    }
    if (ollamaModels.length === 0) {
      fetchOllamaModelsAsync();
    }
    app.activateIgnoringOtherApps(true);
    companionWindow.makeKeyAndOrderFront($());
    recordTelemetry("companion_open", Date.now() - openT0, { tab: activeTabOnOpen });
  }

  // ---- Local Ollama + Gemini Cloud LLM Engine ----
  function cleanupGeminiTask() {
    if (activeGeminiTempBody) {
      try {
        fileManager.removeItemAtPathError($(activeGeminiTempBody), $());
      } catch (e) {}
      activeGeminiTempBody = null;
    }
    activeGeminiTask = null;
    activeGeminiOutPipe = null;
  }

  function fetchOllamaModelsAsync() {
    if (selfTest || activeGeminiTask) return;
    var url = (prefs.ollamaUrl || "http://127.0.0.1:11434").replace(/\/+$/, "") + "/api/tags";
    var outPipe = $.NSPipe.pipe;
    var task = $.NSTask.alloc.init;
    task.launchPath = $("/usr/bin/curl");
    task.arguments = $(["-sS", "--max-time", "3", url]);
    task.standardOutput = outPipe;
    task.standardError = outPipe;

    activeGeminiMode = "ollama_tags";
    activeLLMProvider = "ollama";
    activeGeminiTask = task;
    activeGeminiOutPipe = outPipe;
    activeGeminiTempBody = null;

    $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(
      controller,
      "onGeminiTaskTerminated:",
      $.NSTaskDidTerminateNotification,
      task
    );
    try {
      task.launch;
    } catch (e) {
      cleanupGeminiTask();
    }
  }

  function launchCurlPost(mode, provider, endpoint, headers, bodyObj, timeoutSec) {
    if (activeGeminiTask && !activeGeminiTask.isNil()) {
      try {
        if (activeGeminiTask.isRunning) activeGeminiTask.terminate;
      } catch (e) {}
      cleanupGeminiTask();
    }

    ensureDir(appSupportDir);
    var tempBodyPath = appSupportDir + "/llm_req_" + Date.now() + ".json";
    writeTextFile(tempBodyPath, JSON.stringify(bodyObj), true);

    var configText = 'url = "' + endpoint + '"\n';
    configText += 'header = "Content-Type: application/json"\n';
    for (var i = 0; i < headers.length; i++) {
      configText += 'header = "' + headers[i] + '"\n';
    }
    configText += 'request = "POST"\n';
    configText += 'data-binary = "@' + tempBodyPath + '"\n';

    var inPipe = $.NSPipe.pipe;
    var outPipe = $.NSPipe.pipe;
    var task = $.NSTask.alloc.init;
    task.launchPath = $("/usr/bin/curl");
    task.arguments = $(["-sS", "--max-time", String(timeoutSec || 45), "--config", "-"]);
    task.standardInput = inPipe;
    task.standardOutput = outPipe;
    task.standardError = outPipe;

    activeGeminiMode = mode;
    activeLLMProvider = provider;
    activeGeminiTask = task;
    activeGeminiOutPipe = outPipe;
    activeGeminiTempBody = tempBodyPath;
    activeRequestStartMs = Date.now();

    if (mode === "chat") {
      var mName = provider === "ollama" ? (prefs.ollamaModel || "gemma4:26b-nvfp4") : (prefs.geminiModel || "gemini-flash-lite-latest");
      logEvent("INFO", "llm_request_start", { provider: provider, model: mName });
      sendEventToWebView({ type: "chatProgress", step: "sending", provider: provider, modelName: mName });
    }

    $.NSNotificationCenter.defaultCenter.addObserverSelectorNameObject(
      controller,
      "onGeminiTaskTerminated:",
      $.NSTaskDidTerminateNotification,
      task
    );

    try {
      task.launch;
      var nsCfg = $.NSString.stringWithString($(configText));
      var cfgData = nsCfg.dataUsingEncoding($.NSUTF8StringEncoding);
      inPipe.fileHandleForWriting.writeData(cfgData);
      inPipe.fileHandleForWriting.closeFile;
    } catch (e) {
      cleanupGeminiTask();
      sendEventToWebView({ type: "chatError", message: "Failed to launch curl: " + String(e) });
    }
  }

  function buildConversationSystemPrompt(scenario, starterPhrase) {
    var sceneDesc = "General everyday French conversation practice with a warm coach.";
    if (scenario === "after_school") {
      sceneDesc = "Roleplay as the user's young daughter just coming home from French immersion school in Montreal.";
    } else if (scenario === "cafe") {
      sceneDesc = "Roleplay as a friendly barista at a neighborhood Montreal café or bakery.";
    } else if (scenario === "winter_home") {
      sceneDesc = "Roleplay as the user's young daughter getting ready for a snowy Montreal morning at home.";
    } else if (scenario === "park_social") {
      sceneDesc = "Roleplay as another friendly Montreal parent chatting at the park while the kids play.";
    } else if (scenario === "phrase" && starterPhrase) {
      sceneDesc = "Start a short, natural everyday roleplay built around this phrase: \"" +
        starterPhrase.french + "\" (" + starterPhrase.english + ").";
    }

    return (
      "You are a warm Standard French conversation partner and coach for a Canadian English-speaking dad " +
      "keeping up with his daughter in French immersion.\n" +
      "SCENARIO: " + sceneDesc + "\n" +
      "COACHING GUIDELINES:\n" + (prefs.guidelines || DEFAULT_GUIDELINES) + "\n\n" +
      "Respond ONLY with a single valid JSON object matching this exact schema:\n" +
      "{\n" +
      '  "speaker": "Daughter | Barista | Parent | Coach",\n' +
      '  "french": "Short natural Standard French line (1-2 sentences)",\n' +
      '  "phonetic": "Simple English-friendly hyphenated pronunciation (NO IPA)",\n' +
      '  "english": "Natural English meaning",\n' +
      '  "coaching": "Brief optional tip or gentle polish on what the user said (or empty string)",\n' +
      "  \"suggestions\": [\n" +
      "    { \"french\": \"Short reply idea\", \"phonetic\": \"hyphenated phonetic\", \"english\": \"meaning\" }\n" +
      "  ]\n" +
      "}\n" +
      "Always provide EXACTLY 3 distinct, natural multiple-choice replies in \"suggestions\" " +
      "(e.g., warm/enthusiastic, curious follow-up, and short casual)."
    );
  }

  function runConversationTurn(payload) {
    var systemPrompt = buildConversationSystemPrompt(payload.scenario, payload.starterPhrase);
    var historyMsgs = Array.isArray(payload.messages) ? payload.messages : [];
    var userText = String(payload.userMessage || "").trim();
    if (!userText) {
      userText = "Start the conversation naturally with one short opening line.";
    }

    var explicitForce = (payload.forceProvider === "gemini" || payload.forceProvider === "ollama")
      ? payload.forceProvider
      : null;
    var isFallbackAttempt = Boolean(payload.isFallbackAttempt);
    var replaceIndex = (typeof payload.replaceIndex === "number") ? payload.replaceIndex : -1;

    activeTurnContext = {
      payload: payload,
      forceProvider: explicitForce,
      replaceIndex: replaceIndex,
      isFallbackAttempt: isFallbackAttempt
    };

    var provider = explicitForce || (prefs.llmProvider === "gemini" ? "gemini" : "ollama");
    sendEventToWebView({ type: "chatLoading", provider: provider });

    if (provider === "ollama") {
      var oUrl = (prefs.ollamaUrl || "http://127.0.0.1:11434").replace(/\/+$/, "") + "/api/chat";
      var oModel = prefs.ollamaModel || "gemma4:26b-nvfp4";
      var oMessages = [{ role: "system", content: systemPrompt }];
      for (var i = 0; i < historyMsgs.length; i++) {
        oMessages.push({
          role: historyMsgs[i].role === "assistant" ? "assistant" : "user",
          content: String(historyMsgs[i].content || "")
        });
      }
      oMessages.push({ role: "user", content: userText });

      launchCurlPost(
        "chat",
        "ollama",
        oUrl,
        [],
        {
          model: oModel,
          stream: false,
          think: false,
          format: "json",
          messages: oMessages
        },
        60
      );
      return;
    }

    // Gemini Cloud
    var apiKey = prefs.geminiApiKey;
    if (!apiKey) {
      sendEventToWebView({
        type: "chatError",
        message: "No Gemini API key configured. Switch to Local Ollama or add a key in Settings."
      });
      return;
    }
    var gModel = prefs.geminiModel || "gemini-flash-lite-latest";
    var gUrl = "https://generativelanguage.googleapis.com/v1beta/models/" + gModel + ":generateContent";
    var gContents = [];
    for (var j = 0; j < historyMsgs.length; j++) {
      gContents.push({
        role: historyMsgs[j].role === "assistant" ? "model" : "user",
        parts: [{ text: String(historyMsgs[j].content || "") }]
      });
    }
    gContents.push({ role: "user", parts: [{ text: userText }] });

    launchCurlPost(
      "chat",
      "gemini",
      gUrl,
      ["x-goog-api-key: " + apiKey.replace(/["\\]/g, "")],
      {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: gContents,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.5
        }
      },
      25
    );
  }

  function tryAutoFallback(reason) {
    if (!activeTurnContext) return false;
    if (prefs.llmProvider !== "auto") return false;
    if (activeLLMProvider !== "ollama") return false;
    if (activeTurnContext.forceProvider && !activeTurnContext.isFallbackAttempt) return false;
    if (activeTurnContext.isFallbackAttempt) return false;
    if (!prefs.geminiApiKey) return false;

    logEvent("INFO", "llm_auto_fallback", { reason: reason });
    sendEventToWebView({ type: "toast", message: "Local Ollama unavailable — fell back to Gemini" });

    var retryPayload = {};
    for (var k in activeTurnContext.payload) {
      if (Object.prototype.hasOwnProperty.call(activeTurnContext.payload, k)) {
        retryPayload[k] = activeTurnContext.payload[k];
      }
    }
    retryPayload.forceProvider = "gemini";
    retryPayload.isFallbackAttempt = true;
    runConversationTurn(retryPayload);
    return true;
  }

  function handleTestLLMConnection(payload) {
    var provider = (payload && payload.llmProvider) ? payload.llmProvider : prefs.llmProvider;
    if (provider === "ollama" || provider === "auto") {
      var oUrl = ((payload && payload.ollamaUrl) || prefs.ollamaUrl || "http://127.0.0.1:11434").replace(/\/+$/, "") + "/api/chat";
      var oModel = (payload && payload.ollamaModel) || prefs.ollamaModel || "gemma4:26b-nvfp4";
      var backupNote = (provider === "auto")
        ? (prefs.geminiApiKey ? " + Gemini backup ready" : " (no Gemini backup key)")
        : "";
      sendEventToWebView({ type: "toast", message: "Testing local Ollama (" + oModel + ")" + backupNote + "…" });
      launchCurlPost(
        "test",
        "ollama",
        oUrl,
        [],
        {
          model: oModel,
          stream: false,
          think: false,
          messages: [{ role: "user", content: "Reply with the single word OK." }]
        },
        30
      );
      return;
    }

    var apiKey = (payload && payload.apiKey && payload.apiKey.trim()) ? payload.apiKey.trim() : prefs.geminiApiKey;
    if (!apiKey) {
      sendEventToWebView({ type: "toast", message: "Paste your Gemini API key first" });
      return;
    }
    var gModel = (payload && payload.model && payload.model.trim()) ? payload.model.trim() : (prefs.geminiModel || "gemini-flash-lite-latest");
    var gUrl = "https://generativelanguage.googleapis.com/v1beta/models/" + gModel + ":generateContent";
    sendEventToWebView({ type: "toast", message: "Testing Gemini (" + gModel + ")…" });
    launchCurlPost(
      "test",
      "gemini",
      gUrl,
      ["x-goog-api-key: " + apiKey.replace(/["\\]/g, "")],
      {
        contents: [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }],
        generationConfig: { maxOutputTokens: 8 }
      },
      15
    );
  }

  function handleWebMessage(rawBody) {
    var msg;
    try {
      msg = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
    } catch (e) {
      return;
    }
    if (!msg || !msg.type) return;
    var payload = msg.payload || {};

    switch (msg.type) {
      case "ready":
        webViewReady = true;
        pushStateToWebView(activeTabOnOpen);
        break;

      case "nextPhrase":
        renderPhrase(pickNextPhrase(), true, true);
        break;

      case "speak":
        speakText(payload.text || currentPhrase.french, Boolean(payload.slow));
        break;

      case "showPhrase": {
        var target = findPhraseById(payload.id);
        if (target) {
          renderPhrase(target, true, true);
          sendEventToWebView({ type: "toast", message: "Updated desktop widget" });
        }
        break;
      }

      case "toggleFavorite": {
        var fid = String(payload.id || "");
        if (!fid) break;
        var pos = favorites.indexOf(fid);
        if (pos === -1) {
          favorites.push(fid);
        } else {
          favorites.splice(pos, 1);
        }
        saveFavorites();
        pushStateToWebView();
        break;
      }

      case "clearHistory":
        history = [];
        saveHistory();
        pushStateToWebView();
        sendEventToWebView({ type: "toast", message: "History cleared" });
        break;

      case "saveCustomPhrase": {
        var gp = payload.phrase;
        if (!gp || !gp.french) break;
        var newPhrase = {
          id: "custom-" + Date.now(),
          french: String(gp.french).trim(),
          phonetic: String(gp.phonetic || "").trim(),
          english: String(gp.english || "").trim(),
          category: String(gp.category || "Montreal Outings").trim(),
          note: String(gp.note || "Added with Gemini").trim()
        };
        customPhrases.unshift(newPhrase);
        saveCustomPhrases();
        shuffleQueue = [];
        if (payload.showNow) {
          renderPhrase(newPhrase, true, true);
          sendEventToWebView({ type: "toast", message: "Saved & shown on widget!" });
        } else {
          pushStateToWebView();
          sendEventToWebView({ type: "toast", message: "Saved to My Phrases!" });
        }
        break;
      }

      case "deleteCustomPhrase": {
        var did = String(payload.id || "");
        customPhrases = customPhrases.filter(function (c) { return c.id !== did; });
        favorites = favorites.filter(function (f) { return f !== did; });
        saveCustomPhrases();
        saveFavorites();
        shuffleQueue = [];
        pushStateToWebView();
        sendEventToWebView({ type: "toast", message: "Custom phrase deleted" });
        break;
      }

      case "sendConversationTurn":
      case "askGemini":
        runConversationTurn(payload);
        break;

      case "refreshOllamaModels":
        fetchOllamaModelsAsync();
        break;

      case "testLLMConnection":
      case "testGeminiKey":
        handleTestLLMConnection(payload);
        break;

      case "openInGemini": {
        var copied = copyToClipboard(payload.prompt || "");
        var gUrl = $.NSURL.URLWithString($("https://gemini.google.com/app"));
        $.NSWorkspace.sharedWorkspace.openURL(gUrl);
        sendEventToWebView({
          type: "toast",
          message: copied ? "Prompt copied — paste into Gemini!" : "Opened Gemini in browser"
        });
        break;
      }

      case "openURL": {
        if (payload.url) {
          var url = $.NSURL.URLWithString($(String(payload.url)));
          if (url && !url.isNil()) {
            $.NSWorkspace.sharedWorkspace.openURL(url);
          }
        }
        break;
      }

      case "updateSettings": {
        if (payload.llmProvider === "auto" || payload.llmProvider === "ollama" || payload.llmProvider === "gemini") {
          prefs.llmProvider = payload.llmProvider;
          prefs.autoFallbackMigrated = true;
        }
        if (typeof payload.ollamaUrl === "string" && payload.ollamaUrl.trim()) {
          prefs.ollamaUrl = payload.ollamaUrl.trim().replace(/\/+$/, "");
        }
        if (typeof payload.ollamaModel === "string" && payload.ollamaModel.trim()) {
          prefs.ollamaModel = payload.ollamaModel.trim();
        }
        if (typeof payload.guidelines === "string" && payload.guidelines.trim()) {
          prefs.guidelines = payload.guidelines.trim();
        }
        if (typeof payload.geminiApiKey === "string") {
          prefs.geminiApiKey = payload.geminiApiKey.trim();
        }
        if (typeof payload.geminiModel === "string" && payload.geminiModel.trim()) {
          prefs.geminiModel = payload.geminiModel.trim();
        }
        if (typeof payload.voice === "string" && payload.voice.trim()) {
          prefs.voice = payload.voice.trim();
        }
        if (typeof payload.floating === "boolean") {
          prefs.floating = payload.floating;
          applyWindowLevel();
        }
        if (payload.refreshMode === "interval" || payload.refreshMode === "daily" || payload.refreshMode === "times" || payload.refreshMode === "manual") {
          prefs.refreshMode = payload.refreshMode;
        }
        if (typeof payload.intervalMinutes === "number" && payload.intervalMinutes >= 0) {
          prefs.intervalMinutes = payload.intervalMinutes;
          if (payload.intervalMinutes === 0 && !payload.refreshMode) {
            prefs.refreshMode = "manual";
          }
        }
        if (Array.isArray(payload.refreshTimes)) {
          prefs.refreshTimes = payload.refreshTimes
            .map(function (t) { return String(t || "").trim(); })
            .filter(function (t) { return /^\d{2}:\d{2}$/.test(t); });
        }
        if (typeof payload.activeHoursEnabled === "boolean") {
          prefs.activeHoursEnabled = payload.activeHoursEnabled;
        }
        if (typeof payload.activeStart === "string" && /^\d{2}:\d{2}$/.test(payload.activeStart)) {
          prefs.activeStart = payload.activeStart;
        }
        if (typeof payload.activeEnd === "string" && /^\d{2}:\d{2}$/.test(payload.activeEnd)) {
          prefs.activeEnd = payload.activeEnd;
        }
        if (typeof payload.notifyOnRefresh === "boolean") {
          prefs.notifyOnRefresh = payload.notifyOnRefresh;
        }
        if (typeof payload.notifySound === "boolean") {
          prefs.notifySound = payload.notifySound;
        }
        scheduleTimer();
        syncMenuStates();
        savePrefs();
        pushStateToWebView();
        sendEventToWebView({ type: "toast", message: "Settings saved" });
        break;
      }

      case "resetPosition":
        resetWidgetPosition();
        break;

      case "clientError":
        logEvent("ERROR", "webview_error", payload);
        break;

      case "openLogsFolder":
        ensureDir(logsDir);
        $.NSWorkspace.sharedWorkspace.openFile($(logsDir));
        break;

      case "openSyncFolder":
        ensureDir(dataDir);
        $.NSWorkspace.sharedWorkspace.openFile($(dataDir));
        break;

      case "resetUsage":
        usage = emptyUsage();
        saveUsage();
        pushStateToWebView();
        sendEventToWebView({ type: "toast", message: "Usage stats reset" });
        break;

      case "markRead": {
        var rPhrase = payload.id ? (findPhraseById(payload.id) || currentPhrase) : currentPhrase;
        markPhraseRead(rPhrase);
        sendEventToWebView({ type: "toast", message: "Marked read · 🔥 " + computeStreakStats().currentStreak + "d streak!" });
        break;
      }

      case "voteFeedback":
        setFeedbackVote(payload);
        break;

      case "testNotification":
        sendPhraseNotification(currentPhrase, true);
        sendEventToWebView({ type: "toast", message: "Test notification sent" });
        break;

      case "resetTelemetry":
        telemetrySamples = [];
        saveTelemetry();
        pushStateToWebView();
        sendEventToWebView({ type: "toast", message: "Telemetry reset" });
        break;

      case "cancelLLM":
        if (activeGeminiTask && !activeGeminiTask.isNil()) {
          try { if (activeGeminiTask.isRunning) activeGeminiTask.terminate; } catch (e) {}
        }
        cleanupGeminiTask();
        sendEventToWebView({ type: "chatCancelled" });
        break;

      case "switchTurnToGemini":
        if (activeGeminiTask && !activeGeminiTask.isNil()) {
          try { if (activeGeminiTask.isRunning) activeGeminiTask.terminate; } catch (e) {}
        }
        cleanupGeminiTask();
        if (activeTurnContext && activeTurnContext.payload) {
          var swPayload = {};
          for (var sk in activeTurnContext.payload) {
            if (Object.prototype.hasOwnProperty.call(activeTurnContext.payload, sk)) {
              swPayload[sk] = activeTurnContext.payload[sk];
            }
          }
          swPayload.forceProvider = "gemini";
          runConversationTurn(swPayload);
        }
        break;
    }
  }

  function resetWidgetPosition() {
    var defaults = defaultPrefs();
    var h = panel.frame.size.height;
    var clamped = clampFrameToScreen(defaults.x, defaults.topY, CARD_WIDTH, h);
    isProgrammaticMove = true;
    panel.setFrameDisplayAnimate(
      $.NSMakeRect(clamped.x, clamped.originY, CARD_WIDTH, h),
      true,
      true
    );
    isProgrammaticMove = false;
    prefs.x = clamped.x;
    prefs.topY = clamped.topY;
    savePrefs();
  }

  // ---- Controller subclass ----
  ObjC.registerSubclass({
    name: "WidgetController",
    superclass: "NSObject",
    methods: {
      "openFullApp:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("openFullApp", function () {
            openCompanionWindow("history");
          });
        }
      },
      "openLogsFolder:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("openLogsFolder", function () {
            ensureDir(logsDir);
            $.NSWorkspace.sharedWorkspace.openFile($(logsDir));
          });
        }
      },
      "openSyncFolder:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("openSyncFolder", function () {
            ensureDir(dataDir);
            $.NSWorkspace.sharedWorkspace.openFile($(dataDir));
          });
        }
      },
      "onCardClick:": {
        types: ["void", ["id"]],
        implementation: function (recognizer) {
          safeCall("onCardClick", function () {
            var loc = recognizer.locationInView(effectView);
            var btns = [openAppBtn, speakBtn, nextBtn, readBtn, copyBtn, thumbUpBtn, thumbDownBtn];
            for (var i = 0; i < btns.length; i++) {
              var bf = btns[i].frame;
              if (
                loc.x >= bf.origin.x &&
                loc.x <= bf.origin.x + bf.size.width &&
                loc.y >= bf.origin.y &&
                loc.y <= bf.origin.y + bf.size.height
              ) {
                return;
              }
            }
            openCompanionWindow("history");
          });
        }
      },
      "nextPhrase:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("nextPhrase", function () {
            renderPhrase(pickNextPhrase(), true, true);
          });
        }
      },
      "speakPhrase:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("speakPhrase", function () {
            speakText(currentPhrase.french, false);
          });
        }
      },
      "copyPhrase:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("copyPhrase", function () {
            var formatted =
              currentPhrase.french +
              " (" +
              currentPhrase.phonetic +
              ") — " +
              currentPhrase.english;
            if (copyToClipboard(formatted)) {
              var okImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription($("checkmark"), $("Copied"));
              if (okImg && !okImg.isNil()) {
                copyBtn.image = okImg.imageWithSymbolConfiguration(symbolConfig);
              }
              copyBtn.contentTintColor = $.NSColor.systemGreenColor;
              if (copyResetTimer && !copyResetTimer.isNil()) {
                copyResetTimer.invalidate;
              }
              if (!selfTest) {
                copyResetTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
                  1.2,
                  controller,
                  "resetCopyIcon:",
                  $(),
                  false
                );
              }
            }
          });
        }
      },
      "resetCopyIcon:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("resetCopyIcon", function () {
            var docImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription($("doc.on.doc"), $("Copy phrase to clipboard"));
            if (docImg && !docImg.isNil()) {
              copyBtn.image = docImg.imageWithSymbolConfiguration(symbolConfig);
            }
            copyBtn.contentTintColor = $.NSColor.secondaryLabelColor;
            copyResetTimer = null;
          });
        }
      },
      "setDesktopMode:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("setDesktopMode", function () {
            prefs.floating = false;
            applyWindowLevel();
            syncMenuStates();
            savePrefs();
            pushStateToWebView();
          });
        }
      },
      "setFloatingMode:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("setFloatingMode", function () {
            prefs.floating = true;
            applyWindowLevel();
            syncMenuStates();
            savePrefs();
            pushStateToWebView();
          });
        }
      },
      "setInterval:": {
        types: ["void", ["id"]],
        implementation: function (sender) {
          safeCall("setInterval", function () {
            prefs.intervalMinutes = Number(sender.tag);
            syncMenuStates();
            scheduleTimer();
            savePrefs();
            pushStateToWebView();
          });
        }
      },
      "resetPosition:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("resetPosition", function () {
            resetWidgetPosition();
          });
        }
      },
      "openPhrasesFile:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("openPhrasesFile", function () {
            $.NSWorkspace.sharedWorkspace.openFile($(phrasesPath));
          });
        }
      },
      "reloadPhrases:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("reloadPhrases", function () {
            try {
              builtInPhrases = loadPhrasesFromDisk();
              shuffleQueue = [];
              renderPhrase(pickNextPhrase(), true, true);
            } catch (e) {
              logEvent("ERROR", "reloadPhrases", String(e.message || e));
              var alert = $.NSAlert.alloc.init;
              alert.messageText = $("Could not reload phrases.json");
              alert.informativeText = $(String(e.message || e));
              alert.alertStyle = $.NSAlertStyleWarning;
              alert.runModal;
            }
          });
        }
      },
      "markRead:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("markRead", function () {
            markPhraseRead(currentPhrase);
          });
        }
      },
      "voteUp:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("voteUp", function () {
            if (!currentPhrase) return;
            var isCustomP = customPhrases.some(function (c) { return c.id === currentPhrase.id; });
            setFeedbackVote({
              id: currentPhrase.id,
              vote: "up",
              source: isCustomP ? (currentPhrase.source || "gemini") : "curated",
              category: currentPhrase.category,
              french: currentPhrase.french
            });
          });
        }
      },
      "voteDown:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("voteDown", function () {
            if (!currentPhrase) return;
            var isCustomP = customPhrases.some(function (c) { return c.id === currentPhrase.id; });
            setFeedbackVote({
              id: currentPhrase.id,
              vote: "down",
              source: isCustomP ? (currentPhrase.source || "gemini") : "curated",
              category: currentPhrase.category,
              french: currentPhrase.french
            });
          });
        }
      },
      "onTimer:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("onTimer", function () {
            checkRefreshSchedule();
          });
        }
      },
      "quitApp:": {
        types: ["void", ["id"]],
        implementation: function () {
          safeCall("quitApp", function () {
            logEvent("INFO", "app_quit", "user_requested");
            stopSpeech();
            cleanupGeminiTask();
            if (rotationTimer && !rotationTimer.isNil()) {
              rotationTimer.invalidate;
              rotationTimer = null;
            }
            app.terminate($());
          });
        }
      },
      "windowDidMove:": {
        types: ["void", ["id"]],
        implementation: function (notification) {
          safeCall("windowDidMove", function () {
            if (isProgrammaticMove) return;
            var sender = notification.object;
            if (sender && companionWindow && Boolean(sender.isEqual(companionWindow))) {
              return;
            }
            var f = panel.frame;
            prefs.x = Math.round(f.origin.x);
            prefs.topY = Math.round(f.origin.y + f.size.height);
            savePrefs();
          });
        }
      },
      "windowShouldClose:": {
        types: ["bool", ["id"]],
        implementation: function (sender) {
          if (companionWindow && Boolean(sender.isEqual(companionWindow))) {
            companionWindow.orderOut($());
            return false;
          }
          return true;
        }
      },
      "userContentController:didReceiveScriptMessage:": {
        types: ["void", ["id", "id"]],
        implementation: function (ucc, message) {
          safeCall("webMessage", function () {
            var body = ObjC.unwrap(message.body);
            handleWebMessage(body);
          });
        }
      },
      "onGeminiTaskTerminated:": {
        types: ["void", ["id"]],
        implementation: function (notification) {
          safeCall("onGeminiTaskTerminated", function () {
            var task = notification.object;
            if (!activeGeminiTask) return;
            var taskPid = -1;
            var activePid = -2;
            try { taskPid = Number(task.processIdentifier); } catch (e) {}
            try { activePid = Number(activeGeminiTask.processIdentifier); } catch (e) {}
            if (taskPid !== activePid) return;
            $.NSNotificationCenter.defaultCenter.removeObserverNameObject(
              controller,
              $.NSTaskDidTerminateNotification,
              task
            );
            var elapsedMs = activeRequestStartMs ? (Date.now() - activeRequestStartMs) : 0;

            var rawOut = "";
            try {
              var data = activeGeminiOutPipe.fileHandleForReading.readDataToEndOfFile;
              var nsStr = $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding);
              if (nsStr && !nsStr.isNil()) {
                rawOut = ObjC.unwrap(nsStr);
              }
            } catch (e) {}

            var mode = activeGeminiMode;
            var provider = activeLLMProvider;
            var ctx = activeTurnContext;
            cleanupGeminiTask();

            if (mode === "ollama_tags") {
              recordTelemetry("ollama_models", elapsedMs, {});
              try {
                var tags = JSON.parse(rawOut);
                if (tags && Array.isArray(tags.models)) {
                  ollamaModels = tags.models.map(function (m) { return m.name; });
                  if (ollamaModels.length > 0 && ollamaModels.indexOf(prefs.ollamaModel) === -1) {
                    prefs.ollamaModel = ollamaModels[0];
                    savePrefs();
                  }
                  pushStateToWebView();
                }
              } catch (e) {}
              return;
            }

            if (!rawOut || !rawOut.trim()) {
              logEvent("WARN", "llm_empty_response", { mode: mode, provider: provider });
              if (mode === "chat" && tryAutoFallback("empty_response")) return;
              if (mode === "test") {
                sendEventToWebView({ type: "toast", message: "No response from " + provider });
              } else {
                sendEventToWebView({ type: "chatError", message: "No response from " + provider + ". Is Ollama running?" });
              }
              return;
            }

            try {
              var json = JSON.parse(rawOut);
              if (json.error) {
                var errMsg = (typeof json.error === "string" ? json.error : json.error.message) || (provider + " error");
                logEvent("ERROR", "llm_api_error", { mode: mode, provider: provider, message: errMsg });
                if (mode === "chat" && tryAutoFallback("api_error")) return;
                if (mode === "test") {
                  sendEventToWebView({ type: "toast", message: "Error: " + errMsg });
                } else {
                  sendEventToWebView({ type: "chatError", message: errMsg });
                }
                return;
              }

              var text = "";
              if (provider === "ollama") {
                text = json.message && json.message.content ? json.message.content : "";
              } else {
                text =
                  json.candidates &&
                  json.candidates[0] &&
                  json.candidates[0].content &&
                  json.candidates[0].content.parts &&
                  json.candidates[0].content.parts[0] &&
                  json.candidates[0].content.parts[0].text;
              }

              var modelName = provider === "ollama" ? prefs.ollamaModel : prefs.geminiModel;
              var inTok = 0;
              var outTok = 0;
              var timingInfo = { totalMs: elapsedMs };
              if (provider === "ollama") {
                inTok = Number(json.prompt_eval_count || 0);
                outTok = Number(json.eval_count || 0);
                timingInfo.loadMs = Math.round(Number(json.load_duration || 0) / 1e6);
                timingInfo.promptMs = Math.round(Number(json.prompt_eval_duration || 0) / 1e6);
                timingInfo.genMs = Math.round(Number(json.eval_duration || 0) / 1e6);
              } else {
                var um = json.usageMetadata || {};
                inTok = Number(um.promptTokenCount || 0);
                outTok = Number(um.candidatesTokenCount || 0) + Number(um.thoughtsTokenCount || 0);
              }
              recordTelemetry(provider === "ollama" ? "llm_local" : "llm_gemini", elapsedMs, timingInfo);
              recordUsageEvent(provider, modelName, inTok, outTok, mode, Boolean(ctx && ctx.isFallbackAttempt));

              if (mode === "test") {
                logEvent("INFO", "llm_test_ok", { provider: provider, model: modelName, elapsedMs: elapsedMs });
                pushStateToWebView();
                sendEventToWebView({
                  type: "toast",
                  message: (provider === "ollama" ? "Ollama connected (" + prefs.ollamaModel + ")" : "Gemini connected (" + prefs.geminiModel + ")") + " · " + (elapsedMs / 1000).toFixed(1) + "s!"
                });
                return;
              }
              if (!text) {
                logEvent("WARN", "llm_no_text", { mode: mode, provider: provider });
                if (mode === "chat" && tryAutoFallback("empty_text")) return;
                sendEventToWebView({ type: "chatError", message: "Empty response from " + provider + "." });
                return;
              }
              var turnObj = JSON.parse(text);
              logEvent("INFO", "chat_turn_ok", { provider: provider, model: modelName, inTok: inTok, outTok: outTok, elapsedMs: elapsedMs, fellBack: Boolean(ctx && ctx.isFallbackAttempt), speaker: turnObj.speaker || "" });
              pushStateToWebView();
              sendEventToWebView({
                type: "chatReply",
                data: turnObj,
                provider: provider,
                modelName: modelName,
                latencyMs: elapsedMs,
                timing: timingInfo,
                fellBack: Boolean(ctx && ctx.isFallbackAttempt),
                replaceIndex: (ctx && typeof ctx.replaceIndex === "number") ? ctx.replaceIndex : -1
              });
            } catch (e) {
              logEvent("ERROR", "llm_parse_error", { mode: mode, provider: provider, snippet: rawOut.slice(0, 180) });
              if (mode === "chat" && tryAutoFallback("parse_error")) return;
              if (mode === "test") {
                sendEventToWebView({ type: "toast", message: "Connection failed: " + rawOut.slice(0, 90) });
              } else {
                sendEventToWebView({ type: "chatError", message: "Could not parse " + provider + " reply: " + rawOut.slice(0, 160) });
              }
            }
          });
        }
      }
    }
  });

  var controller = $.WidgetController.alloc.init;
  panel.delegate = controller;

  openAppBtn.target = controller;
  openAppBtn.action = "openFullApp:";
  speakBtn.target = controller;
  speakBtn.action = "speakPhrase:";
  nextBtn.target = controller;
  nextBtn.action = "nextPhrase:";
  readBtn.target = controller;
  readBtn.action = "markRead:";
  copyBtn.target = controller;
  copyBtn.action = "copyPhrase:";
  thumbUpBtn.target = controller;
  thumbUpBtn.action = "voteUp:";
  thumbDownBtn.target = controller;
  thumbDownBtn.action = "voteDown:";

  // Clean click anywhere on the frosted card opens the companion app (drag still works!)
  var clickGesture = $.NSClickGestureRecognizer.alloc.initWithTargetAction(
    controller,
    "onCardClick:"
  );
  effectView.addGestureRecognizer(clickGesture);

  var lastRefreshMs = Date.now();
  var firedSlotsToday = { date: localDateKey(new Date()), slots: [] };
  var stdApp = Application.currentApplication();
  stdApp.includeStandardAdditions = true;

  function sendPhraseNotification(phrase, force) {
    if (selfTest || !phrase) return;
    if (!force && !prefs.notifyOnRefresh) return;
    try {
      var opts = {
        withTitle: "🇫🇷 " + (phrase.category || "French Phrase"),
        subtitle: phrase.french
      };
      if (prefs.notifySound) {
        opts.soundName = "Pop";
      }
      stdApp.displayNotification(phrase.phonetic + " — " + phrase.english, opts);
      logEvent("INFO", "notification_sent", { id: phrase.id, force: Boolean(force) });
    } catch (e) {
      logEvent("WARN", "notification_failed", String((e && e.message) || e));
    }
  }

  function checkRefreshSchedule() {
    var mode = prefs.refreshMode || "interval";
    if (mode === "manual") return;

    var now = new Date();
    var hhmm = localTimeHHMM(now);
    var today = localDateKey(now);

    if (mode === "interval") {
      if (prefs.activeHoursEnabled) {
        if (hhmm < prefs.activeStart || hhmm > prefs.activeEnd) {
          return;
        }
      }
      var mins = Math.max(1, Number(prefs.intervalMinutes || 30));
      if (Date.now() - lastRefreshMs >= mins * 60 * 1000) {
        lastRefreshMs = Date.now();
        var nextP = pickNextPhrase();
        renderPhrase(nextP, true, true);
        sendPhraseNotification(nextP, false);
      }
      return;
    }

    // "daily" or "times"
    if (firedSlotsToday.date !== today) {
      firedSlotsToday = { date: today, slots: [] };
    }
    var slots = mode === "daily"
      ? (prefs.refreshTimes && prefs.refreshTimes.length ? [prefs.refreshTimes[0]] : ["08:00"])
      : (prefs.refreshTimes || []);

    if (slots.indexOf(hhmm) !== -1 && firedSlotsToday.slots.indexOf(hhmm) === -1) {
      firedSlotsToday.slots.push(hhmm);
      lastRefreshMs = Date.now();
      var slotP = pickNextPhrase();
      renderPhrase(slotP, true, true);
      sendPhraseNotification(slotP, false);
    }
  }

  function scheduleTimer() {
    if (rotationTimer && !rotationTimer.isNil()) {
      rotationTimer.invalidate;
      rotationTimer = null;
    }
    if (!selfTest) {
      rotationTimer = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
        30,
        controller,
        "onTimer:",
        $(),
        true
      );
    }
  }

  function addMenuItem(menu, title, action) {
    var item = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($(title), action, $(""));
    item.target = controller;
    menu.addItem(item);
    return item;
  }

  function createMenu() {
    var menu = $.NSMenu.alloc.initWithTitle($("Allo"));
    menu.autoenablesItems = false;

    addMenuItem(menu, "Open Allo", "openFullApp:");
    menu.addItem($.NSMenuItem.separatorItem);

    addMenuItem(menu, "Next Phrase", "nextPhrase:");
    addMenuItem(menu, "Listen in French", "speakPhrase:");
    addMenuItem(menu, "Copy Phrase", "copyPhrase:");
    menu.addItem($.NSMenuItem.separatorItem);

    desktopMenuItems.push(addMenuItem(menu, "Keep on Desktop", "setDesktopMode:"));
    floatingMenuItems.push(addMenuItem(menu, "Float Above Windows", "setFloatingMode:"));

    var rotateItem = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($("Auto-Rotate"), null, $(""));
    var rotateSubmenu = $.NSMenu.alloc.initWithTitle($("Auto-Rotate"));
    rotateSubmenu.autoenablesItems = false;
    for (var i = 0; i < INTERVAL_OPTIONS.length; i++) {
      var opt = INTERVAL_OPTIONS[i];
      var optItem = addMenuItem(rotateSubmenu, opt.label, "setInterval:");
      optItem.tag = opt.minutes;
      intervalMenuItems.push(optItem);
    }
    rotateItem.submenu = rotateSubmenu;
    menu.addItem(rotateItem);

    addMenuItem(menu, "Reset Position", "resetPosition:");
    menu.addItem($.NSMenuItem.separatorItem);

    addMenuItem(menu, "Edit Phrases…", "openPhrasesFile:");
    addMenuItem(menu, "Reload Phrases", "reloadPhrases:");
    if (syncActive) {
      addMenuItem(menu, "Open iCloud Sync Folder…", "openSyncFolder:");
    }
    addMenuItem(menu, "Open Logs Folder…", "openLogsFolder:");
    menu.addItem($.NSMenuItem.separatorItem);

    var verItem = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(
      $("Version " + appVersionInfo.version),
      null,
      $("")
    );
    verItem.enabled = false;
    menu.addItem(verItem);

    addMenuItem(menu, "Quit Allo", "quitApp:");
    return menu;
  }

  var statusMenu = createMenu();
  var contextMenu = createMenu();
  syncMenuStates();
  effectView.menu = contextMenu;

  var statusItem = $.NSStatusBar.systemStatusBar.statusItemWithLength(
    $.NSVariableStatusItemLength
  );
  var statusBtn = statusItem.button;
  if (statusBtn && !statusBtn.isNil()) {
    var barImg = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription(
      $("text.bubble"),
      $("French Phrase Widget")
    );
    if (barImg && !barImg.isNil()) {
      barImg.template = true;
      statusBtn.image = barImg;
    } else {
      statusBtn.title = $("FR");
    }
    statusBtn.toolTip = $("Allo");
  }
  statusItem.menu = statusMenu;

  // ---- Initial display or self-test ----
  if (selfTest) {
    ensureCompanionWindow();
    var minH = Infinity;
    var maxH = 0;
    for (var p = 0; p < builtInPhrases.length; p++) {
      var metrics = renderPhrase(builtInPhrases[p], false, false);
      if (metrics.height < minH) minH = metrics.height;
      if (metrics.height > maxH) maxH = metrics.height;
    }
    var htmlLoaded = Boolean(readTextFile(appHtmlPath));
    return JSON.stringify({
      status: "ok",
      version: appVersionInfo.version,
      buildDate: appVersionInfo.buildDate,
      phraseCount: builtInPhrases.length,
      cardWidth: CARD_WIDTH,
      minHeight: minH,
      maxHeight: maxH,
      defaultVoice: prefs.voice,
      hidesOnDeactivate: Boolean(panel.hidesOnDeactivate),
      hasClickGesture: !clickGesture.isNil(),
      hasMainMenu: !app.mainMenu.isNil(),
      hasWebView: webView !== null && !webView.isNil(),
      htmlLoaded: htmlLoaded,
      iCloudAvailable: iCloudAvailable,
      menusDistinct: statusItem.menu !== effectView.menu
    }, null, 2);
  }

  logEvent("INFO", "app_start", {
    version: appVersionInfo.version,
    buildDate: appVersionInfo.buildDate,
    voice: prefs.voice,
    llmProvider: prefs.llmProvider,
    phraseCount: builtInPhrases.length,
    customCount: customPhrases.length,
    syncActive: syncActive
  });
  renderPhrase(pickNextPhrase(), false, true);
  panel.orderFrontRegardless;
  scheduleTimer();
  recordTelemetry("app_startup", Date.now() - appBootStartMs, { version: appVersionInfo.version });

  app.run;
}
