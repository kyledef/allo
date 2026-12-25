// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: comments;

// French Phrase Companion — iPad / iPhone Scriptable Widget
// Syncs automatically with your Mac via iCloud Drive/FrenchPhraseWidget
//
// One-time setup in Scriptable:
// 1. Scriptable Settings → File Bookmarks → "+"
// 2. Select: iCloud Drive / FrenchPhraseWidget
// 3. Name the bookmark exactly: FrenchPhraseWidget
// 4. Add a Scriptable widget to your iPad Home Screen and pick this script.

const BOOKMARK_NAME = "FrenchPhraseWidget";

const FALLBACK_PHRASES = [
  {
    id: "home-morning",
    french: "Bon matin, ma puce !",
    phonetic: "bohn mah-tahn, mah poos!",
    english: "Good morning, sweetheart!",
    category: "At Home",
    note: "In Québec, « Bon matin » is the warm everyday way to say good morning."
  },
  {
    id: "home-winter-gear",
    french: "Mets ta tuque et tes mitaines !",
    phonetic: "meh tah took ay tay mee-ten!",
    english: "Put on your beanie and your mittens!",
    category: "At Home",
    note: "« Tuque » is the classic Canadian/Québécois word for a winter knit hat."
  },
  {
    id: "school-how-day",
    french: "Comment s'est passée ta journée à l'école ?",
    phonetic: "koh-mahn seh pah-say tah zhoor-nay ah lay-kohl?",
    english: "How was your day at school?",
    category: "After School",
    note: "Go-to pickup question to invite her to switch into French."
  },
  {
    id: "play-its-okay",
    french: "C'est correct !",
    phonetic: "say koh-rekt!",
    english: "It's okay! / That's totally fine!",
    category: "Play & Feelings",
    note: "Quintessential Québec phrase — you'll hear it everywhere in Montreal."
  },
  {
    id: "play-dont-give-up",
    french: "Lâche pas !",
    phonetic: "lash pah!",
    english: "Keep going! / Don't give up!",
    category: "Play & Feelings",
    note: "Beloved Québécois encouragement for skating, reading, or anything tricky."
  },
  {
    id: "mtl-for-here-to-go",
    french: "C'est pour ici ou pour emporter ?",
    phonetic: "say poor ee-see oo poor ahm-por-tay?",
    english: "Is that for here or to go?",
    category: "Montreal Outings",
    note: "You'll hear this at almost every Montreal café and bakery counter."
  },
  {
    id: "mtl-welcome",
    french: "Bienvenue !",
    phonetic: "byahn-vuh-noo!",
    english: "You're welcome!",
    category: "Montreal Outings",
    note: "In Québec, « Bienvenue ! » is the everyday way to say you're welcome."
  },
  {
    id: "soc-good-weekend",
    french: "Bonne fin de semaine !",
    phonetic: "bun fahn duh suh-men!",
    english: "Have a great weekend!",
    category: "Everyday Social",
    note: "In Québec, people say « fin de semaine » instead of « week-end »."
  }
];

async function readJsonFromBookmark(fm, folder, filename) {
  const fullPath = fm.joinPath(folder, filename);
  if (!fm.fileExists(fullPath)) return null;
  if (fm.isFileStoredIniCloud(fullPath) && !fm.isFileDownloaded(fullPath)) {
    await fm.downloadFileFromiCloud(fullPath);
  }
  const raw = fm.readString(fullPath);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

async function loadPhrases() {
  const fm = FileManager.iCloud();
  let linked = false;
  let phrases = [];

  if (fm.bookmarkExists(BOOKMARK_NAME)) {
    linked = true;
    const folder = fm.bookmarkedPath(BOOKMARK_NAME);
    const custom = await readJsonFromBookmark(fm, folder, "custom_phrases.json");
    const builtIn = await readJsonFromBookmark(fm, folder, "phrases.json");
    if (Array.isArray(custom)) phrases = phrases.concat(custom);
    if (Array.isArray(builtIn)) phrases = phrases.concat(builtIn);
  }

  if (phrases.length === 0) {
    phrases = FALLBACK_PHRASES;
  }
  return { phrases, linked };
}

function pickRandomPhrase(phrases) {
  const idx = Math.floor(Math.random() * phrases.length);
  return phrases[idx];
}

function createWidget(phrase, family) {
  const isSmall = family === "small";
  const isLarge = family === "large";

  const w = new ListWidget();
  w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#1c1c1e"));
  w.setPadding(isSmall ? 14 : 18, isSmall ? 14 : 20, isSmall ? 14 : 18, isSmall ? 14 : 20);

  const labelColor = Color.dynamic(new Color("#1d1d1f"), new Color("#f5f5f7"));
  const secondaryColor = Color.dynamic(new Color("#636366"), new Color("#aeaeb2"));
  const accentColor = Color.dynamic(new Color("#0066cc"), new Color("#4aa3ff"));
  const dividerColor = Color.dynamic(new Color("#000000", 0.1), new Color("#ffffff", 0.14));

  // Header
  const header = w.addText(`🇫🇷  ${(phrase.category || "FRENCH").toUpperCase()}`);
  header.font = Font.semiboldSystemFont(isSmall ? 9.5 : 11);
  header.textColor = secondaryColor;
  header.lineLimit = 1;

  w.addSpacer(isSmall ? 6 : 8);

  // French phrase
  const french = w.addText(phrase.french);
  french.font = Font.semiboldSystemFont(isSmall ? 15 : isLarge ? 23 : 19);
  french.textColor = labelColor;
  french.minimumScaleFactor = 0.72;
  french.lineLimit = isSmall ? 3 : 2;

  w.addSpacer(4);

  // Phonetic pronunciation
  const phonetic = w.addText(phrase.phonetic);
  phonetic.font = Font.italicSystemFont(isSmall ? 11 : isLarge ? 15 : 13);
  phonetic.textColor = accentColor;
  phonetic.minimumScaleFactor = 0.75;
  phonetic.lineLimit = 2;

  w.addSpacer(isSmall ? 6 : 10);

  // Subtle divider
  const line = w.addStack();
  line.backgroundColor = dividerColor;
  line.size = new Size(0, 1);

  w.addSpacer(isSmall ? 6 : 8);

  // English translation
  const english = w.addText(phrase.english);
  english.font = Font.regularSystemFont(isSmall ? 12 : isLarge ? 16 : 14);
  english.textColor = labelColor;
  english.minimumScaleFactor = 0.75;
  english.lineLimit = 2;

  if (isLarge && phrase.note) {
    w.addSpacer(12);
    const note = w.addText(`💡 ${phrase.note}`);
    note.font = Font.regularSystemFont(12.5);
    note.textColor = secondaryColor;
    note.lineLimit = 4;
  }

  w.addSpacer();
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}

async function speakFrench(text) {
  const req = Speech.speak(text);
  return req;
}

async function runInteractive(phrases, linked) {
  let current = pickRandomPhrase(phrases);
  while (true) {
    const alert = new Alert();
    alert.title = `🇫🇷 ${current.category}`;
    let msg = `${current.french}\n\n${current.phonetic}\n${current.english}`;
    if (current.note) msg += `\n\n💡 ${current.note}`;
    if (!linked) {
      msg += `\n\n(Using built-in starter set. To sync all ${phrases.length}+ phrases from your Mac, add a Scriptable File Bookmark named "${BOOKMARK_NAME}" pointing to iCloud Drive/FrenchPhraseWidget.)`;
    }
    alert.message = msg;
    alert.addAction("🔊 Listen in French");
    alert.addAction("↻ Next Phrase");
    alert.addAction("Browse All");
    alert.addCancelAction("Close");

    const choice = await alert.presentAlert();
    if (choice === 0) {
      Speech.speak(current.french);
    } else if (choice === 1) {
      current = pickRandomPhrase(phrases);
    } else if (choice === 2) {
      const table = new UITable();
      table.showSeparators = true;
      for (const p of phrases) {
        const row = new UITableRow();
        row.height = 68;
        const cell = row.addText(p.french, `${p.phonetic}  —  ${p.english}`);
        cell.titleFont = Font.semiboldSystemFont(15);
        cell.subtitleFont = Font.regularSystemFont(12);
        row.dismissOnSelect = true;
        row.onSelect = () => {
          current = p;
        };
        table.addRow(row);
      }
      await table.present();
    } else {
      break;
    }
  }
}

const { phrases, linked } = await loadPhrases();
const phrase = pickRandomPhrase(phrases);

if (config.runsInWidget) {
  const widget = createWidget(phrase, config.widgetFamily || "medium");
  Script.setWidget(widget);
} else {
  await runInteractive(phrases, linked);
}
Script.complete();
