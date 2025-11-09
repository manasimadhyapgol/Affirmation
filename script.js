// ============ Utilities ============
const $ = (s) => document.querySelector(s);
const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1800);
};

// Save/load API key
const KEY_STORAGE = "bgio_api_key";
function saveKey() {
  localStorage.setItem(KEY_STORAGE, $("#apiKey").value.trim());
  toast("API key saved");
}
function loadKey() {
  const k = localStorage.getItem(KEY_STORAGE) || "";
  $("#apiKey").value = k;
  return k;
}
function clearKey() {
  localStorage.removeItem(KEY_STORAGE);
  $("#apiKey").value = "";
  toast("Key removed");
}

// Simple affirmation chooser based on user text
const AFFIRM = [
  {
    re: /पढ़|study|focus|exam|ध्यान/i,
    a: "मैं शांत होकर अभी के काम पर ध्यान देता/देती हूँ।",
  },
  {
    re: /डर|भय|fear|anxi|worry/i,
    a: "मैं गहरी साँस लेता/लेती हूँ और भरोसा रखता/रखती हूँ।",
  },
  {
    re: /fail|असफल|result|job|नौकरी/i,
    a: "मैं आज प्रयास पर ध्यान देता/देती हूँ; फल समय पर आएगा।",
  },
  {
    re: /क्रोध|anger|jealous|greed|लोभ/i,
    a: "मैं संयम चुनता/चुनती हूँ — मैं प्रतिक्रिया नहीं, उत्तर देता/देती हूँ।",
  },
  { re: /.*/, a: "मैं कृष्ण की कृपा में अपना कदम आगे बढ़ाता/बढ़ाती हूँ।" },
];
function pickAffirm(text) {
  return (AFFIRM.find((x) => x.re.test(text)) || AFFIRM.at(-1)).a;
}

// Try to shorten/“सरल बनाना” long Hindi lines
function saralHindi(text) {
  if (!text) return "";
  // Remove extra quotes, brackets, spaces
  let t = text
    .replace(/\\s+/g, " ")
    .replace(/[“”"']+/g, "")
    .trim();
  // Keep first sentence up to ~140 chars
  const dot = t.indexOf("।") !== -1 ? "।" : ".";
  const first = t.split(dot)[0];
  t = first.length ? first : t;
  if (t.length > 140) t = t.slice(0, 140).trim() + "…";
  // Make tone simple/positive if ends rough
  return t.endsWith("।") ? t : t + "।";
}

// ============ BhagavadGita.io Provider ============
const BGIO = {
  base: "https://api.bhagavadgita.io/v2",
  async chapters(key) {
    const r = await fetch(
      `${this.base}/chapters?api_key=${encodeURIComponent(key)}`
    );
    if (!r.ok) throw new Error("Chapters fetch failed");
    const arr = await r.json(); // [{chapter_number, verses_count, ...}]
    return arr
      .sort((a, b) => a.chapter_number - b.chapter_number)
      .map((x) => x.verses_count);
  },
  async verse(ch, sl, key) {
    const r = await fetch(
      `${this.base}/chapters/${ch}/verses/${sl}?api_key=${encodeURIComponent(
        key
      )}`
    );
    if (!r.ok) throw new Error("Verse fetch failed");
    const v = await r.json();
    // Pick Hindi translation if available; else English
    let hindi = "";
    let english = "";
    if (Array.isArray(v.translations)) {
      for (const t of v.translations) {
        const lang = (t.language || t.lang || "").toString().toLowerCase();
        if (!hindi && lang.includes("hindi"))
          hindi = t.description || t.meaning || "";
        if (!english && lang.includes("english"))
          english = t.description || t.meaning || "";
      }
    }
    return {
      ch,
      sl,
      skt: v.text || v.transliteration || "",
      trHindi: hindi,
      trEnglish: english,
    };
  },
};

// Cache chapter verse counts to avoid extra calls
let VERSE_COUNTS = null;

async function getRandomVerse(key) {
  if (!key) throw new Error("API key missing");
  if (!VERSE_COUNTS) VERSE_COUNTS = await BGIO.chapters(key);
  const ch = 1 + Math.floor(Math.random() * VERSE_COUNTS.length);
  const max = VERSE_COUNTS[ch - 1] || 47;
  const sl = 1 + Math.floor(Math.random() * max);
  return await BGIO.verse(ch, sl, key);
}

function render(v, textInput) {
  const ref = `भगवद्गीता ${v.ch}.${v.sl}`;
  const skt = v.skt || "(संस्कृत उपलब्ध नहीं)";
  const trRaw = v.trHindi || v.trEnglish || "";
  const tr = saralHindi(trRaw || "संदेश: कर्म करते रहो, चिंता मत करो।");
  const aff = pickAffirm(textInput);

  $("#ref").textContent = ref;
  $("#skt").textContent = skt;
  $("#tr").textContent = tr;
  $("#affirm").textContent = aff;
  $("#result").classList.remove("hidden");
}

// ============ Events ============
$("#btn-save-key").addEventListener("click", saveKey);
$("#btn-clear-key").addEventListener("click", clearKey);

$("#btn-guidance").addEventListener("click", async () => {
  const key = loadKey();
  const text = $("#problem").value.trim();
  if (!text) {
    toast("कृपया अपनी चिंता लिखें");
    return;
  }
  try {
    const v = await getRandomVerse(key);
    render(v, text);
  } catch (e) {
    console.error(e);
    toast("API से कनेक्ट नहीं हो सका। API key जाँचें।");
  }
});

$("#btn-random").addEventListener("click", async () => {
  const key = loadKey();
  try {
    const v = await getRandomVerse(key);
    render(v, "random");
  } catch (e) {
    console.error(e);
    toast("API से कनेक्ट नहीं हो सका।");
  }
});

$("#btn-another").addEventListener("click", async () => {
  const key = loadKey();
  try {
    const v = await getRandomVerse(key);
    render(v, $("#problem").value.trim());
  } catch (e) {
    toast("फिर से कोशिश करें");
  }
});

$("#btn-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(
      `${$("#ref").textContent}\n${$("#skt").textContent}\n${
        $("#tr").textContent
      }\nAffirmation: ${$("#affirm").textContent}`
    );
    toast("कॉपी हो गया ✅");
  } catch {
    toast("कॉपी नहीं हुआ");
  }
});

// init
loadKey();
